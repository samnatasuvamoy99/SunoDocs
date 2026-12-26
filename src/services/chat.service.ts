import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { chatRepository } from "@/repositories/chat.repository";
import { indexDocumentChunks, retrieveRelevantChunks } from "@/lib/rag/retrieval";
import { createSarvamChatCompletion } from "@/lib/sarvam/chat";
import { codeToPrismaLang } from "@/lib/auth/session";
import { SUNODOCS_SYSTEM_PROMPT } from "@/constants";
import { AppError, Errors } from "@/lib/errors/app-error";
import type { LanguageCode, SourceCitation } from "@/types";
import type { SarvamChatMessage } from "@/lib/sarvam/types";

const groundedResponseSchema = z.object({
  answer: z.string().min(1),
  citedChunkIds: z.array(z.string()).default([]),
});

function languageInstruction(language: LanguageCode): string {
  switch (language) {
    case "bn-IN":
      return "Respond in natural Bengali (বাংলা). Keep commonly used English technical terms, mathematical expressions, formulas, and code syntax intact where that improves clarity.";
    case "hi-IN":
      return "Respond in natural Hindi (हिन्दी). Keep commonly used English technical terms, mathematical expressions, formulas, and code syntax intact where that improves clarity.";
    default:
      return "Respond in clear, structured academic English. Preserve mathematical expressions, formulas, and code syntax.";
  }
}

function insufficientInfoMessage(language: LanguageCode): string {
  switch (language) {
    case "bn-IN":
      return "আপলোড করা ডকুমেন্টে এই প্রশ্নের উত্তর দেওয়ার মতো পর্যাপ্ত তথ্য পাওয়া যায়নি। অন্য কোনো অধ্যায় বা স্পষ্ট প্রশ্ন জিজ্ঞাসা করে দেখুন।";
    case "hi-IN":
      return "अपलोड किए गए दस्तावेज़ में इस प्रश्न का विश्वसनीय उत्तर देने के लिए पर्याप्त जानकारी नहीं मिली। कृपया कोई अन्य अध्याय या अधिक स्पष्ट प्रश्न पूछें।";
    default:
      return "The uploaded document does not contain enough information to answer this question confidently. Try rephrasing your question or checking another chapter.";
  }
}

function parseGroundedJson(rawText: string): z.infer<typeof groundedResponseSchema> {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  // Attempt direct parse, then extract first JSON object block if surrounded by prose
  const candidates = [cleaned];
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      const validated = groundedResponseSchema.safeParse(parsed);
      if (validated.success) return validated.data;
    } catch {
      // try next candidate
    }
  }

  // Safe fallback: treat plain text as answer with zero fabricated citations
  return {
    answer: cleaned,
    citedChunkIds: [],
  };
}

function buildExcerpt(content: string): string {
  const single = content.replace(/\s+/g, " ").trim();
  return single.length > 260 ? `${single.slice(0, 257)}…` : single;
}

export const chatService = {
  async askDocument(params: {
    userId: string;
    documentId: string;
    documentIds?: string[];
    conversationId?: string;
    question: string;
    language: LanguageCode;
  }) {
    const requestedDocIds = Array.from(
      new Set(
        params.documentIds?.length
          ? params.documentIds
          : [params.documentId]
      )
    );

    // Strictly verify ownership & COMPLETED status for every requested document
    const ownedDocs = await prisma.document.findMany({
      where: {
        id: { in: requestedDocIds },
        userId: params.userId,
      },
      select: {
        id: true,
        title: true,
        status: true,
        _count: { select: { chunks: true, pages: true } },
      },
    });

    if (ownedDocs.length !== requestedDocIds.length) {
      throw Errors.notFound("One or more documents were not found or access is denied.");
    }

    const notReady = ownedDocs.find((d) => d.status !== "COMPLETED");
    if (notReady) {
      throw new AppError(
        "DOCUMENT_NOT_READY",
        `"${notReady.title}" is still processing (${notReady.status}). AI chat unlocks once extraction completes.`,
        409
      );
    }

    // Backfill chunks automatically if an older COMPLETED doc has extracted pages but 0 chunks
    for (const doc of ownedDocs) {
      if (doc._count.chunks === 0 && doc._count.pages > 0) {
        await indexDocumentChunks(doc.id);
      }
    }

    const prismaLang = codeToPrismaLang(params.language);

    // Load or create conversation anchored to the primary document
    let conversationId = params.conversationId;
    if (conversationId) {
      const existing = await prisma.conversation.findFirst({
        where: { id: conversationId, userId: params.userId },
        select: { id: true },
      });
      if (!existing) throw Errors.notFound("Conversation not found.");
    } else {
      const title =
        params.question.trim().slice(0, 60) || "New Study Chat";
      const created = await chatRepository.createConversation({
        userId: params.userId,
        documentId: params.documentId,
        title,
        language: prismaLang,
      });
      conversationId = created.id;
    }

    // Load conversation history BEFORE generating (never persist unanswered user turn on AI failure)
    const history = await chatRepository.getRecentMessages(conversationId, 6);

    // Retrieve relevant chunks (vector + FTS hybrid, strictly user-isolated)
    const { chunks, retrievalMode } = await retrieveRelevantChunks({
      userId: params.userId,
      documentIds: requestedDocIds,
      query: params.question,
    });

    if (chunks.length === 0) {
      const fallback = insufficientInfoMessage(params.language);
      await chatRepository.addMessage({
        conversationId,
        role: "USER",
        content: params.question.trim(),
        language: prismaLang,
      });
      const assistantMsg = await chatRepository.addMessage({
        conversationId,
        role: "ASSISTANT",
        content: fallback,
        language: prismaLang,
        sources: [],
        modelUsed: "rag-guard",
      });
      return {
        conversationId,
        retrievalMode,
        message: assistantMsg,
        sources: [] as SourceCitation[],
      };
    }

    // Build context with opaque server-controlled chunk IDs
    const chunkMap = new Map(chunks.map((c) => [c.id, c]));
    const contextBlock = chunks
      .map(
        (c) =>
          `[CHUNK:${c.id} | Page ${c.pageNumber}]\n${c.content}`
      )
      .join("\n\n---\n\n");

    const messages: SarvamChatMessage[] = [
      {
        role: "system",
        content: `${SUNODOCS_SYSTEM_PROMPT}

Output format rules:
Return ONLY valid JSON matching this exact schema (no markdown fences outside JSON):
{"answer":"your clear grounded answer","citedChunkIds":["exact CHUNK id strings used"]}

Only include IDs copied verbatim from the [CHUNK:...] headers in the latest user message.
Answer ONLY the CURRENT QUESTION in the latest user message — do not re-answer earlier questions from history.
If the provided context does not contain enough information to answer, clearly state that in "answer" and return "citedChunkIds": [].`,
      },
      ...history
        .filter((m) => m.role === "USER" || m.role === "ASSISTANT")
        .map((m) => ({
          role: m.role === "USER" ? ("user" as const) : ("assistant" as const),
          content: m.content,
        })),
      {
        role: "user",
        content: `Language instruction: ${languageInstruction(params.language)}

Document context:

${contextBlock}

CURRENT QUESTION: ${params.question.trim()}`,
      },
    ];

    const completion = await createSarvamChatCompletion({
      messages,
      temperature: 0.2,
      maxTokens: 4096,
      reasoningEffort: "none",
      responseFormat: { type: "json_object" },
    });

    const parsed = parseGroundedJson(completion.content);

    // Strictly resolve citations server-side against retrieved chunk IDs ONLY
    const seen = new Set<string>();
    const sources: SourceCitation[] = [];
    for (const rawId of parsed.citedChunkIds) {
      const cleanId = rawId.replace(/^CHUNK:/i, "").trim();
      const matched = chunkMap.get(cleanId);
      if (matched && !seen.has(matched.id)) {
        seen.add(matched.id);
        sources.push({
          documentId: matched.documentId,
          pageNumber: matched.pageNumber,
          chunkId: matched.id,
          excerpt: buildExcerpt(matched.content),
        });
      }
    }

    // Persist USER + ASSISTANT turn together ONLY after AI generation succeeded
    await chatRepository.addMessage({
      conversationId,
      role: "USER",
      content: params.question.trim(),
      language: prismaLang,
    });

    const assistantMsg = await chatRepository.addMessage({
      conversationId,
      role: "ASSISTANT",
      content: parsed.answer,
      language: prismaLang,
      sources,
      modelUsed: completion.model,
      tokenUsage: completion.usage
        ? {
            promptTokens: completion.usage.promptTokens,
            completionTokens: completion.usage.completionTokens,
            totalTokens: completion.usage.totalTokens,
          }
        : undefined,
    });

    return {
      conversationId,
      retrievalMode,
      message: assistantMsg,
      sources,
    };
  },
};
