import { prisma } from "@/lib/db/prisma";
import { chunkRepository } from "@/repositories/chunk.repository";
import { chunkDocumentPages } from "./chunker";
import { createSarvamEmbeddingProvider } from "@/lib/sarvam/embeddings";
import { LIMITS } from "@/constants";
import type { ChunkCandidate, RetrievalOptions } from "./types";

const EMBED_BATCH_SIZE = 16;
const MIN_COSINE_SIMILARITY = 0.65; // Calibrated for Sarvam embeddinggemma-2 (unrelated ~0.57, cross-lingual match ~0.76, exact ~0.87)
const RRF_K = 60;

export interface IndexingResult {
  documentId: string;
  chunkCount: number;
  embeddedCount: number;
  embeddingModel: string | null;
}

/**
 * Generates page-aware chunks for all extracted DocumentPage rows of a document,
 * computes 768-dim Sarvam `embeddinggemma-2` embeddings in batches, and stores
 * them in pgvector. Falls back safely to FTS-ready NULL embeddings if provider
 * temporarily fails.
 */
export async function indexDocumentChunks(
  documentId: string
): Promise<IndexingResult> {
  const pages = await prisma.documentPage.findMany({
    where: { documentId },
    orderBy: { pageNumber: "asc" },
    select: { id: true, pageNumber: true, content: true },
  });

  if (pages.length === 0) {
    return {
      documentId,
      chunkCount: 0,
      embeddedCount: 0,
      embeddingModel: null,
    };
  }

  const chunks = chunkDocumentPages(pages);
  if (chunks.length === 0) {
    return {
      documentId,
      chunkCount: 0,
      embeddedCount: 0,
      embeddingModel: null,
    };
  }

  const provider = createSarvamEmbeddingProvider();
  const embeddings: Array<number[] | null> = new Array(chunks.length).fill(null);
  let embeddedCount = 0;
  let anyEmbeddingSucceeded = false;

  for (let start = 0; start < chunks.length; start += EMBED_BATCH_SIZE) {
    const slice = chunks.slice(start, start + EMBED_BATCH_SIZE);
    try {
      const vectors = await provider.embedTexts(slice.map((c) => c.content));
      for (let i = 0; i < vectors.length; i++) {
        if (vectors[i]?.length === provider.dimensions) {
          embeddings[start + i] = vectors[i];
          embeddedCount++;
          anyEmbeddingSucceeded = true;
        }
      }
    } catch (err) {
      console.error(
        "[RAG_EMBED_BATCH_WARN]",
        err instanceof Error ? err.message : err
      );
      // Continue cleanly; chunks remain searchable via PostgreSQL full-text search
    }
  }

  const savedCount = await chunkRepository.replaceDocumentChunks(
    documentId,
    chunks,
    anyEmbeddingSucceeded ? provider.modelName : null,
    embeddings
  );

  return {
    documentId,
    chunkCount: savedCount,
    embeddedCount,
    embeddingModel: anyEmbeddingSucceeded ? provider.modelName : null,
  };
}

/**
 * Retrieves top-K grounded document chunks strictly scoped to `userId` and `documentIds`.
 * Combines pgvector cosine similarity + PostgreSQL full-text search using Reciprocal Rank Fusion.
 * Honestly reports `retrievalMode`: "hybrid", "vector", or "fts".
 */
export async function retrieveRelevantChunks(
  options: RetrievalOptions
): Promise<{ chunks: ChunkCandidate[]; retrievalMode: "vector" | "fts" | "hybrid" }> {
  const topK = options.topK ?? LIMITS.TOP_K;
  const fetchLimit = Math.max(topK * 2, 10);
  const provider = createSarvamEmbeddingProvider();

  let vectorRows: Awaited<ReturnType<typeof chunkRepository.searchByVector>> = [];
  let vectorOk = false;

  try {
    const [queryEmbedding] = await provider.embedTexts([options.query]);
    if (queryEmbedding?.length === provider.dimensions) {
      vectorRows = await chunkRepository.searchByVector({
        userId: options.userId,
        documentIds: options.documentIds,
        queryEmbedding,
        embeddingModel: provider.modelName,
        topK: fetchLimit,
      });
      vectorOk = true;
    }
  } catch (err) {
    console.error(
      "[RAG_QUERY_EMBED_FALLBACK]",
      err instanceof Error ? err.message : err
    );
  }

  const ftsRows = await chunkRepository
    .searchByFullText({
      userId: options.userId,
      documentIds: options.documentIds,
      query: options.query,
      topK: fetchLimit,
    })
    .catch(() => []);

  const filteredVector = vectorRows.filter(
    (r) => r.similarity >= MIN_COSINE_SIMILARITY
  );

  // Merge using Reciprocal Rank Fusion
  const merged = new Map<
    string,
    {
      id: string;
      documentId: string;
      pageNumber: number;
      chunkIndex: number;
      content: string;
      tokenCount: number;
      score: number;
      fromVector: boolean;
      fromFts: boolean;
    }
  >();

  filteredVector.forEach((row, idx) => {
    const rrf = 1 / (RRF_K + idx + 1);
    merged.set(row.id, {
      id: row.id,
      documentId: row.documentId,
      pageNumber: row.pageNumber,
      chunkIndex: row.chunkIndex,
      content: row.content,
      tokenCount: row.tokenCount,
      score: rrf + row.similarity * 0.01,
      fromVector: true,
      fromFts: false,
    });
  });

  ftsRows.forEach((row, idx) => {
    const rrf = 1 / (RRF_K + idx + 1);
    const existing = merged.get(row.id);
    if (existing) {
      existing.score += rrf;
      existing.fromFts = true;
    } else {
      merged.set(row.id, {
        id: row.id,
        documentId: row.documentId,
        pageNumber: row.pageNumber,
        chunkIndex: row.chunkIndex,
        content: row.content,
        tokenCount: row.tokenCount,
        score: rrf,
        fromVector: false,
        fromFts: true,
      });
    }
  });

  const ranked = Array.from(merged.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  const hasVec = ranked.some((r) => r.fromVector);
  const hasFts = ranked.some((r) => r.fromFts);
  const retrievalMode: "vector" | "fts" | "hybrid" =
    hasVec && hasFts
      ? "hybrid"
      : hasVec || (vectorOk && ranked.length === 0)
        ? "vector"
        : "fts";

  return {
    retrievalMode,
    chunks: ranked.map((r) => ({
      id: r.id,
      documentId: r.documentId,
      pageNumber: r.pageNumber,
      chunkIndex: r.chunkIndex,
      content: r.content,
      tokenCount: r.tokenCount,
      score: Number(r.score.toFixed(6)),
      retrievalMode:
        r.fromVector && r.fromFts ? "hybrid" : r.fromVector ? "vector" : "fts",
    })),
  };
}
