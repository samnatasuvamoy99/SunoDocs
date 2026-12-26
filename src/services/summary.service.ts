import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { createSarvamChatCompletion } from "@/lib/sarvam/chat";
import { codeToPrismaLang } from "@/lib/auth/session";
import { SUNODOCS_SYSTEM_PROMPT } from "@/constants";
import { AppError, Errors } from "@/lib/errors/app-error";
import type { LanguageCode, SummaryType } from "@/types";

const MAX_CONTEXT_CHARS = 24_000;

const summaryJsonSchema = z.object({
  title: z.string().min(1).max(160),
  content: z.string().min(1),
  mainConcepts: z.array(z.string()).default([]),
  keyTakeaways: z.array(z.string()).default([]),
  importantDefs: z
    .array(
      z.object({
        term: z.string(),
        definition: z.string(),
      })
    )
    .default([]),
});

function summaryTypeInstruction(type: SummaryType): string {
  switch (type) {
    case "SHORT":
      return "Create a concise SHORT summary (1-2 crisp paragraphs + 3-5 core takeaways).";
    case "DETAILED":
      return "Create a comprehensive DETAILED summary covering every major section clearly with examples.";
    case "BEGINNER":
      return "Create a BEGINNER-FRIENDLY explanation using simple everyday analogies and zero unnecessary jargon.";
    case "IMPORTANT_POINTS":
      return "Create high-yield IMPORTANT POINTS focusing on the most essential facts, relationships, and rules.";
    case "EXAM_NOTES":
      return "Create structured EXAM PREPARATION NOTES highlighting definitions, formulas, key distinctions, and likely exam points.";
  }
}

function languageInstruction(language: LanguageCode): string {
  switch (language) {
    case "bn-IN":
      return "Write in natural Bengali (বাংলা). Preserve technical English terms, formulas, and code syntax where that improves clarity.";
    case "hi-IN":
      return "Write in natural Hindi (हिन्दी). Preserve technical English terms, formulas, and code syntax where that improves clarity.";
    default:
      return "Write in clear academic English. Preserve formulas, technical terms, and code syntax.";
  }
}

function buildSummaryCacheKey(params: {
  documentId: string;
  summaryType: SummaryType;
  language: LanguageCode;
  pageStart: number;
  pageEnd: number;
}): string {
  return crypto
    .createHash("sha256")
    .update(
      `${params.documentId}:${params.summaryType}:${params.language}:${params.pageStart}:${params.pageEnd}`
    )
    .digest("hex");
}

function parseSummaryJson(
  rawText: string,
  fallbackTitle: string
): z.infer<typeof summaryJsonSchema> {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const candidates = [cleaned];
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      const result = summaryJsonSchema.safeParse(parsed);
      if (result.success) return result.data;
    } catch {
      // try next
    }
  }

  return {
    title: fallbackTitle,
    content: cleaned,
    mainConcepts: [],
    keyTakeaways: [],
    importantDefs: [],
  };
}

export const summaryService = {
  async generateOrGetCached(params: {
    userId: string;
    documentId: string;
    summaryType: SummaryType;
    language: LanguageCode;
    pageStart?: number;
    pageEnd?: number;
    forceRegenerate?: boolean;
  }) {
    const doc = await prisma.document.findFirst({
      where: { id: params.documentId, userId: params.userId },
      select: { id: true, title: true, status: true, pageCount: true },
    });
    if (!doc) throw Errors.notFound("Document not found.");
    if (doc.status !== "COMPLETED") {
      throw new AppError(
        "DOCUMENT_NOT_READY",
        "Wait until document extraction completes before generating summaries.",
        409
      );
    }

    const totalPages = Math.max(1, doc.pageCount);
    const pageStart = Math.max(1, Math.min(totalPages, params.pageStart ?? 1));
    const pageEnd = Math.max(
      pageStart,
      Math.min(totalPages, params.pageEnd ?? totalPages)
    );

    const cacheKey = buildSummaryCacheKey({
      documentId: doc.id,
      summaryType: params.summaryType,
      language: params.language,
      pageStart,
      pageEnd,
    });

    if (!params.forceRegenerate) {
      const cached = await prisma.summary.findUnique({ where: { cacheKey } });
      if (cached && cached.userId === params.userId) {
        return { summary: cached, cached: true };
      }
    }

    const pages = await prisma.documentPage.findMany({
      where: {
        documentId: doc.id,
        pageNumber: { gte: pageStart, lte: pageEnd },
      },
      orderBy: { pageNumber: "asc" },
      select: { pageNumber: true, content: true },
    });

    if (pages.length === 0) {
      throw Errors.notFound("No extracted content found for the selected page range.");
    }

    // Build bounded context preserving exact source page numbers
    const includedPages: number[] = [];
    let context = "";
    for (const p of pages) {
      const block = `[Page ${p.pageNumber}]\n${p.content.trim()}\n\n`;
      if (context.length + block.length > MAX_CONTEXT_CHARS && includedPages.length > 0) {
        break;
      }
      context += block;
      includedPages.push(p.pageNumber);
    }

    const completion = await createSarvamChatCompletion({
      temperature: 0.25,
      maxTokens: 4096,
      reasoningEffort: "none",
      responseFormat: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${SUNODOCS_SYSTEM_PROMPT}

Return ONLY valid JSON with this exact schema (no markdown fences):
{
  "title": "Concise chapter/section summary title",
  "content": "Well-structured summary prose",
  "mainConcepts": ["concept 1", "concept 2"],
  "keyTakeaways": ["takeaway 1", "takeaway 2"],
  "importantDefs": [{"term": "Term", "definition": "Short grounded definition"}]
}

Do not invent facts outside the supplied pages.`,
        },
        {
          role: "user",
          content: `Summary mode: ${summaryTypeInstruction(params.summaryType)}
Language instruction: ${languageInstruction(params.language)}

Document: ${doc.title} (Pages ${includedPages[0]}-${includedPages[includedPages.length - 1]})

${context}`,
        },
      ],
    });

    const parsed = parseSummaryJson(
      completion.content,
      `${doc.title} — ${params.summaryType.replace(/_/g, " ")}`
    );
    const prismaLang = codeToPrismaLang(params.language);

    const summary = await prisma.summary.upsert({
      where: { cacheKey },
      create: {
        userId: params.userId,
        documentId: doc.id,
        title: parsed.title,
        summaryType: params.summaryType,
        language: prismaLang,
        pageStart,
        pageEnd,
        content: parsed.content,
        mainConcepts: parsed.mainConcepts as unknown as Prisma.InputJsonValue,
        keyTakeaways: parsed.keyTakeaways as unknown as Prisma.InputJsonValue,
        importantDefs: parsed.importantDefs as unknown as Prisma.InputJsonValue,
        sourcePages: includedPages,
        cacheKey,
        modelUsed: completion.model,
      },
      update: {
        title: parsed.title,
        content: parsed.content,
        mainConcepts: parsed.mainConcepts as unknown as Prisma.InputJsonValue,
        keyTakeaways: parsed.keyTakeaways as unknown as Prisma.InputJsonValue,
        importantDefs: parsed.importantDefs as unknown as Prisma.InputJsonValue,
        sourcePages: includedPages,
        modelUsed: completion.model,
      },
    });

    return { summary, cached: false };
  },

  async listByDocument(documentId: string, userId: string) {
    return prisma.summary.findMany({
      where: { documentId, userId },
      orderBy: { updatedAt: "desc" },
    });
  },

  async deleteSummary(summaryId: string, userId: string) {
    const existing = await prisma.summary.findFirst({
      where: { id: summaryId, userId },
      select: { id: true },
    });
    if (!existing) throw Errors.notFound("Summary not found.");
    await prisma.summary.delete({ where: { id: existing.id } });
    return { id: existing.id, deleted: true };
  },
};
