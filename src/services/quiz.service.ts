import { z } from "zod";
import { createHash } from "node:crypto";
import { serializable } from "@/repositories/adaptive.repository";
import { prisma } from "@/lib/db/prisma";
import { createSarvamChatCompletion } from "@/lib/sarvam/chat";
import { codeToPrismaLang } from "@/lib/auth/session";
import { SUNODOCS_SYSTEM_PROMPT } from "@/constants";
import { AppError, Errors } from "@/lib/errors/app-error";
import type { LanguageCode, QuizDifficulty, QuizQuestionType } from "@/types";

const MAX_CONTEXT_CHARS = 22_000;

export const generatedQuizQuestionSchema = z.object({
  questionType: z.enum(["MCQ", "TRUE_FALSE", "CONCEPTUAL"]),
  prompt: z.string().trim().min(5),
  options: z.array(z.string().trim().min(1)).default([]),
  correctAnswer: z.string().trim().min(1),
  explanation: z.string().trim().min(5),
  sourcePage: z.number().int().positive().nullable().optional(),
  conceptId: z.string().nullable().optional(),
});

export const generatedQuizPayloadSchema = z.object({
  title: z.string().trim().min(2).max(140),
  questions: z.array(generatedQuizQuestionSchema).min(1).max(25),
});

export function parseAndValidateQuizJson(
  rawText: string,
  allowedPages: Set<number>
) {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  const candidate =
    first !== -1 && last > first ? cleaned.slice(first, last + 1) : cleaned;

  let json: unknown;
  try {
    json = JSON.parse(candidate);
  } catch {
    throw new AppError(
      "INVALID_QUIZ_JSON",
      "The AI model returned malformed quiz data. Please try generating again.",
      502
    );
  }

  const parsed = generatedQuizPayloadSchema.safeParse(json);
  if (!parsed.success) {
    throw new AppError(
      "INVALID_QUIZ_SCHEMA",
      "Generated quiz failed schema validation. Please retry.",
      502,
      parsed.error.flatten()
    );
  }

  // Clamp sourcePage strictly to actual document pages provided in context
  return {
    title: parsed.data.title,
    questions: parsed.data.questions.map((q) => {
      const validPage =
        q.sourcePage && allowedPages.has(q.sourcePage) ? q.sourcePage : null;
      const options =
        q.questionType === "TRUE_FALSE" && q.options.length < 2
          ? ["True", "False"]
          : q.options;
      if (q.questionType !== "CONCEPTUAL" && (
        options.length !== (q.questionType === "MCQ" ? 4 : 2) ||
        new Set(options.map(v => v.toLowerCase())).size !== options.length || !options.includes(q.correctAnswer))) {
        throw new AppError("INVALID_QUIZ_SCHEMA", "Generated choices or answer key failed validation.", 502);
      }
      return { ...q, options, sourcePage: validPage };
    }),
  };
}

function languageInstruction(language: LanguageCode): string {
  if (language === "bn-IN") {
    return "Write all prompts, options, answers, and explanations in natural Bengali (বাংলা) while preserving technical English terms and formulas.";
  }
  if (language === "hi-IN") {
    return "Write all prompts, options, answers, and explanations in natural Hindi (हिन्दी) while preserving technical English terms and formulas.";
  }
  return "Write clearly in academic English.";
}

export const quizService = {
  async generate(params: {
    userId: string;
    documentId: string;
    pageStart?: number;
    pageEnd?: number;
    questionCount: number;
    difficulty: QuizDifficulty;
    questionTypes: QuizQuestionType[];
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
        "Wait until document extraction completes before generating quizzes.",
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

    const linkedConcepts = await prisma.concept.findMany({ where: { subject: { userId: params.userId }, sources: { some: { documentId: doc.id } } },
      select: { id: true, name: true }, take: 80 });
    const requestMessages = [
      {
        role: "system" as const,
        content: `${SUNODOCS_SYSTEM_PROMPT}

Return ONLY valid JSON matching this exact schema (no markdown fences):
{
  "title": "Short quiz title",
  "questions": [
    {
      "questionType": "MCQ",
      "prompt": "Question text?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Exact matching string from options for MCQ/TRUE_FALSE",
      "explanation": "Concise grounded explanation",
      "sourcePage": 1,
      "conceptId": "matching supplied concept ID or null"
    }
  ]
}

Rules:
- For MCQ, provide exactly 4 distinct options and set correctAnswer to one of those strings verbatim.
- For TRUE_FALSE, set options to ["True", "False"] and correctAnswer to "True" or "False".
- For CONCEPTUAL, set options to [] and give a concise ideal correctAnswer.
- Only use page numbers present in the supplied [Page N] headers.`,
      },
      {
        role: "user" as const,
        content: `Create exactly ${params.questionCount} ${params.difficulty} questions.
Allowed question types: ${params.questionTypes.join(", ")}.
${languageInstruction(params.language)}

Document: ${doc.title}
Concepts to associate where supported: ${JSON.stringify(linkedConcepts)}. Do not force unrelated questions onto a concept. Copy only a matching ID or null.

${context}`,
      },
    ];

    let validated: ReturnType<typeof parseAndValidateQuizJson> | null = null;
    let lastValidationError: AppError | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const completion = await createSarvamChatCompletion({
        temperature: 0.3,
        maxTokens: 4096,
        reasoningEffort: "none",
        responseFormat: { type: "json_object" },
        messages: requestMessages,
      });

      try {
        validated = parseAndValidateQuizJson(completion.content, allowedPages);
        break;
      } catch (err) {
        if (
          err instanceof AppError &&
          (err.code === "INVALID_QUIZ_JSON" || err.code === "INVALID_QUIZ_SCHEMA")
        ) {
          console.warn("[QUIZ_VALIDATION_RETRY]", {
            code: err.code,
            attempt: attempt + 1,
          });
          lastValidationError = err;
          if (attempt === 0) continue;
        }
        throw err;
      }
    }

    if (!validated) {
      throw (
        lastValidationError ??
        new AppError(
          "INVALID_QUIZ_SCHEMA",
          "Generated quiz failed schema validation. Please retry.",
          502
        )
      );
    }

    const quiz = await prisma.quiz.create({
      data: {
        userId: params.userId,
        documentId: doc.id,
        title: validated.title,
        difficulty: params.difficulty,
        language: codeToPrismaLang(params.language),
        pageStart,
        pageEnd,
        questionCount: validated.questions.length,
        questions: {
          create: validated.questions.map((q, idx) => ({
            orderIndex: idx,
            questionType: q.questionType,
            prompt: q.prompt,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            sourcePage: q.sourcePage,
            conceptId: linkedConcepts.find(c => c.id === q.conceptId)?.id ?? null,
          })),
        },
      },
      include: {
        questions: { orderBy: { orderIndex: "asc" } },
        document: { select: { id: true, title: true } },
      },
    });

    return quiz;
  },

  async listByUser(userId: string) {
    return prisma.quiz.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        document: { select: { id: true, title: true } },
        attempts: {
          where: { userId },
          orderBy: { startedAt: "desc" },
          take: 1,
        },
        _count: { select: { questions: true, attempts: true } },
      },
      take: 40,
    });
  },

  async getById(quizId: string, userId: string) {
    const quiz = await prisma.quiz.findFirst({
      where: { id: quizId, userId },
      include: {
        document: { select: { id: true, title: true } },
        questions: { orderBy: { orderIndex: "asc" } },
        attempts: {
          where: { userId },
          orderBy: { startedAt: "desc" },
          include: { answers: true },
          take: 5,
        },
      },
    });
    if (!quiz) throw Errors.notFound("Quiz not found.");
    return quiz;
  },

  async submitAttempt(params: {
    quizId: string;
    userId: string;
    answers: Array<{ questionId: string; selectedAnswer: string }>;
    submissionKey?: string;
  }) {
    const quiz = await prisma.quiz.findFirst({
      where: { id: params.quizId, userId: params.userId },
      include: { questions: true },
    });
    if (!quiz) throw Errors.notFound("Quiz not found.");

    if (new Set(params.answers.map(a => a.questionId)).size !== params.answers.length ||
      params.answers.some(a => !quiz.questions.some(q => q.id === a.questionId))) {
      throw Errors.validation("Submit each question once, using only questions from this quiz.");
    }
    const submissionKey = createHash("sha256").update(JSON.stringify([params.userId, quiz.id,
      params.submissionKey ?? [...params.answers].sort((a, b) => a.questionId.localeCompare(b.questionId))])).digest("hex");

    const answerMap = new Map(
      params.answers.map((a) => [a.questionId, a.selectedAnswer.trim()])
    );

    let score = 0;
    const evaluated = quiz.questions.map((q) => {
      const selected = answerMap.get(q.id) ?? "";
      const isCorrect =
        q.questionType === "CONCEPTUAL"
          ? selected.toLowerCase() === q.correctAnswer.trim().toLowerCase()
          : selected.toLowerCase() === q.correctAnswer.trim().toLowerCase();
      if (isCorrect) score++;
      return {
        questionId: q.id,
        selectedAnswer: selected,
        isCorrect,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        sourcePage: q.sourcePage,
      };
    });

    const totalQuestions = Math.max(1, quiz.questions.length);
    const percentage = Math.round((score / totalQuestions) * 100);

    const attempt = await serializable(async (tx) => {
      const existing = await tx.quizAttempt.findUnique({ where: { submissionKey }, include: { answers: true } });
      if (existing) return existing;
      const created = await tx.quizAttempt.create({
        data: {
          quizId: quiz.id,
          userId: params.userId,
          submissionKey,
          score,
          totalQuestions: quiz.questions.length,
          percentage,
          completedAt: new Date(),
          answers: {
            create: evaluated.map((e) => ({
              questionId: e.questionId,
              selectedAnswer: e.selectedAnswer,
              isCorrect: e.isCorrect,
            })),
          },
        },
        include: { answers: true },
      });

      await tx.notification.create({
        data: {
          userId: params.userId,
          type: "QUIZ_COMPLETED",
          title: "Quiz completed",
          body: `You scored ${score}/${quiz.questions.length} (${percentage}%) on "${quiz.title}".`,
          href: "/dashboard/quizzes",
        },
      });

      return created;
    });


    return {
      attempt,
      score,
      totalQuestions: quiz.questions.length,
      percentage,
      results: evaluated,
    };
  },

  async deleteQuiz(quizId: string, userId: string) {
    const existing = await prisma.quiz.findFirst({
      where: { id: quizId, userId },
      select: { id: true },
    });
    if (!existing) throw Errors.notFound("Quiz not found.");
    await prisma.quiz.delete({ where: { id: existing.id } });
    return { id: existing.id, deleted: true };
  },
};
