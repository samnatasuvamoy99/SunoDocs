import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { createSarvamChatCompletion } from "@/lib/sarvam/chat";
import { codeToPrismaLang } from "@/lib/auth/session";
import { SUNODOCS_SYSTEM_PROMPT } from "@/constants";
import { AppError, Errors } from "@/lib/errors/app-error";
import type { FlashcardStatus, LanguageCode, QuizDifficulty } from "@/types";

const MAX_CONTEXT_CHARS = 22_000;

export const generatedFlashcardsSchema = z.object({
  flashcards: z
    .array(
      z.object({
        question: z.string().trim().min(3),
        answer: z.string().trim().min(2),
        topic: z.string().trim().min(1).max(80).default("General"),
        sourcePage: z.number().int().positive().nullable().optional(),
        difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),
      })
    )
    .min(1)
    .max(30),
});

/**
 * SM-2 spaced repetition calculation (pure, unit-testable).
 */
export function computeSm2Schedule(params: {
  quality: number; // 0..5 (e.g. 1=Again/Revision, 3=Hard, 5=Known)
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}): {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: Date;
  status: FlashcardStatus;
} {
  const q = Math.max(0, Math.min(5, Math.round(params.quality)));
  let { easeFactor, intervalDays, repetitions } = params;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2))
  );

  const nextReviewAt = new Date(Date.now() + intervalDays * 86_400_000);
  const status: FlashcardStatus =
    q >= 4 ? "KNOWN" : q === 3 ? "LEARNING" : "REVISION";

  return { easeFactor, intervalDays, repetitions, nextReviewAt, status };
}

function languageInstruction(language: LanguageCode): string {
  if (language === "bn-IN") {
    return "Write questions, answers, and topics in natural Bengali (বাংলা), keeping English technical terms intact where helpful.";
  }
  if (language === "hi-IN") {
    return "Write questions, answers, and topics in natural Hindi (हिन्दी), keeping English technical terms intact where helpful.";
  }
  return "Write concisely in clear academic English.";
}

export const flashcardService = {
  async generate(params: {
    userId: string;
    documentId: string;
    pageStart?: number;
    pageEnd?: number;
    count: number;
    difficulty: QuizDifficulty;
    language: LanguageCode;
  }) {
    const doc = await prisma.document.findFirst({
      where: { id: params.documentId, userId: params.userId },
      select: { id: true, title: true, status: true, pageCount: true },
    });
    if (!doc) throw Errors.notFound("Document not found.");
    if (doc.status !== "COMPLETED") {
      throw new AppError(
        "DOCUMENT_NOT_READY",
        "Wait until document extraction completes before generating flashcards.",
        409
      );
    }

    const totalPages = Math.max(1, doc.pageCount);
    const pageStart = Math.max(1, Math.min(totalPages, params.pageStart ?? 1));
    const pageEnd = Math.max(
      pageStart,
      Math.min(totalPages, params.pageEnd ?? totalPages)
    );

    const pages = await prisma.documentPage.findMany({
      where: { documentId: doc.id, pageNumber: { gte: pageStart, lte: pageEnd } },
      orderBy: { pageNumber: "asc" },
      select: { pageNumber: true, content: true },
    });
    if (pages.length === 0) {
      throw Errors.notFound("No extracted content found for the selected page range.");
    }

    let context = "";
    const allowedPages = new Set<number>();
    for (const p of pages) {
      const block = `[Page ${p.pageNumber}]\n${p.content.trim()}\n\n`;
      if (context.length + block.length > MAX_CONTEXT_CHARS && allowedPages.size > 0) {
        break;
      }
      context += block;
      allowedPages.add(p.pageNumber);
    }

    const completion = await createSarvamChatCompletion({
      temperature: 0.3,
      maxTokens: 4096,
      reasoningEffort: "none",
      responseFormat: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${SUNODOCS_SYSTEM_PROMPT}

Return ONLY valid JSON matching this exact schema (no markdown fences):
{
  "flashcards": [
    {
      "question": "Short active-recall prompt",
      "answer": "Crisp accurate answer",
      "topic": "Short topic label",
      "sourcePage": 1,
      "difficulty": "MEDIUM"
    }
  ]
}

Only cite page numbers present in the supplied [Page N] headers.`,
        },
        {
          role: "user",
          content: `Generate ${params.count} ${params.difficulty} study flashcards.
${languageInstruction(params.language)}

Document: ${doc.title}

${context}`,
        },
      ],
    });

    const cleaned = completion.content
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    const candidate =
      first !== -1 && last > first ? cleaned.slice(first, last + 1) : cleaned;

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(candidate);
    } catch {
      throw new AppError(
        "INVALID_FLASHCARD_JSON",
        "AI returned malformed flashcard JSON. Please try again.",
        502
      );
    }

    const validated = generatedFlashcardsSchema.safeParse(rawJson);
    if (!validated.success) {
      throw new AppError(
        "INVALID_FLASHCARD_SCHEMA",
        "Generated flashcards failed validation. Please retry.",
        502
      );
    }

    const prismaLang = codeToPrismaLang(params.language);
    const created = await prisma.$transaction(
      validated.data.flashcards.map((fc) =>
        prisma.flashcard.create({
          data: {
            userId: params.userId,
            documentId: doc.id,
            question: fc.question,
            answer: fc.answer,
            topic: fc.topic || "General",
            sourcePage:
              fc.sourcePage && allowedPages.has(fc.sourcePage)
                ? fc.sourcePage
                : null,
            difficulty: fc.difficulty ?? params.difficulty,
            language: prismaLang,
            status: "NEW",
          },
          include: {
            document: { select: { id: true, title: true } },
          },
        })
      )
    );

    return created;
  },

  async listByUser(userId: string, documentId?: string, status?: FlashcardStatus) {
    return prisma.flashcard.findMany({
      where: {
        userId,
        ...(documentId ? { documentId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: [{ nextReviewAt: "asc" }, { createdAt: "desc" }],
      include: {
        document: { select: { id: true, title: true } },
        _count: { select: { reviews: true } },
      },
      take: 150,
    });
  },

  async reviewFlashcard(params: {
    flashcardId: string;
    userId: string;
    status?: FlashcardStatus;
    quality?: number;
  }) {
    const card = await prisma.flashcard.findFirst({
      where: { id: params.flashcardId, userId: params.userId },
    });
    if (!card) throw Errors.notFound("Flashcard not found.");

    const quality =
      params.quality ??
      (params.status === "KNOWN"
        ? 5
        : params.status === "LEARNING"
          ? 3
          : 1);

    const schedule = computeSm2Schedule({
      quality,
      easeFactor: card.easeFactor,
      intervalDays: card.intervalDays,
      repetitions: card.repetitions,
    });

    const [updated] = await prisma.$transaction([
      prisma.flashcard.update({
        where: { id: card.id },
        data: {
          status: params.status ?? schedule.status,
          easeFactor: schedule.easeFactor,
          intervalDays: schedule.intervalDays,
          repetitions: schedule.repetitions,
          nextReviewAt: schedule.nextReviewAt,
          lastReviewedAt: new Date(),
        },
        include: { document: { select: { id: true, title: true } } },
      }),
      prisma.flashcardReview.create({
        data: {
          flashcardId: card.id,
          quality,
          wasKnown: (params.status ?? schedule.status) === "KNOWN",
        },
      }),
    ]);

    return updated;
  },

  async deleteFlashcard(flashcardId: string, userId: string) {
    const existing = await prisma.flashcard.findFirst({
      where: { id: flashcardId, userId },
      select: { id: true },
    });
    if (!existing) throw Errors.notFound("Flashcard not found.");
    await prisma.flashcard.delete({ where: { id: existing.id } });
    return { id: existing.id, deleted: true };
  },
};
