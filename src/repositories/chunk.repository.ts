import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { GeneratedChunk } from "@/lib/rag/chunker";

function toVectorLiteral(vec: number[]): string {
  return `[${vec.map((n) => (Number.isFinite(n) ? n : 0)).join(",")}]`;
}

export interface VectorSearchRow {
  id: string;
  documentId: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  similarity: number;
}

export interface FtsSearchRow {
  id: string;
  documentId: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  rank: number;
}

const INSERT_BATCH_SIZE = 100;

export const chunkRepository = {
  async replaceDocumentChunks(
    documentId: string,
    chunks: GeneratedChunk[],
    embeddingModel: string | null,
    embeddings: Array<number[] | null>,
    transaction?: Prisma.TransactionClient
  ) {
    const write = async (tx: Prisma.TransactionClient) => {
        await tx.documentChunk.deleteMany({ where: { documentId } });

        for (let start = 0; start < chunks.length; start += INSERT_BATCH_SIZE) {
          const end = Math.min(chunks.length, start + INSERT_BATCH_SIZE);
          const rowsSql: Prisma.Sql[] = [];

          for (let i = start; i < end; i++) {
            const chunk = chunks[i];
            const vec = embeddings[i] ?? null;
            const id = `chk_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
            const hasVec = Boolean(vec && vec.length > 0 && embeddingModel);
            const vectorExpr = hasVec
              ? Prisma.sql`${toVectorLiteral(vec!)}::vector`
              : Prisma.sql`NULL`;
            const modelVal = hasVec ? embeddingModel : null;

            rowsSql.push(
              Prisma.sql`(
                ${id},
                ${documentId},
                ${chunk.pageId},
                ${chunk.pageNumber},
                ${chunk.chunkIndex},
                ${chunk.content},
                ${chunk.tokenCount},
                ${modelVal},
                ${vectorExpr},
                ${JSON.stringify(chunk.metadata)}::jsonb,
                NOW()
              )`
            );
          }

          if (rowsSql.length > 0) {
            await tx.$executeRaw(
              Prisma.sql`
                INSERT INTO "DocumentChunk" (
                  "id", "documentId", "pageId", "pageNumber", "chunkIndex",
                  "content", "tokenCount", "embeddingModel", "embedding", "metadata", "createdAt"
                )
                VALUES ${Prisma.join(rowsSql)}
              `
            );
          }
        }

        return chunks.length;
      };
    return transaction ? write(transaction) : prisma.$transaction(write, { maxWait: 15_000, timeout: 60_000 });
  },

  async updateEmbeddings(documentId: string, updates: Array<{ id: string; content: string; vector: number[] }>, model: string) {
    if (!updates.length) return 0;
    const values = updates.map(row => Prisma.sql`(${row.id}, ${row.content}, ${toVectorLiteral(row.vector)}::vector)`);
    return prisma.$executeRaw(Prisma.sql`UPDATE "DocumentChunk" c SET "embedding" = v.embedding, "embeddingModel" = ${model}
      FROM (VALUES ${Prisma.join(values)}) AS v(id, content, embedding)
      WHERE c.id = v.id AND c."documentId" = ${documentId} AND c.content = v.content`);
  },

  /**
   * User-isolated pgvector cosine similarity search.
   * Always joins "Document" and filters by userId AND documentIds.
   */
  async searchByVector(params: {
    userId: string;
    documentIds: string[];
    queryEmbedding: number[];
    embeddingModel: string;
    topK: number;
  }): Promise<VectorSearchRow[]> {
    if (params.documentIds.length === 0) return [];
    const vectorLiteral = toVectorLiteral(params.queryEmbedding);

    return prisma.$queryRaw<VectorSearchRow[]>`
      SELECT
        c."id",
        c."documentId",
        c."pageNumber",
        c."chunkIndex",
        c."content",
        c."tokenCount",
        (1 - (c."embedding" <=> ${vectorLiteral}::vector))::float8 AS "similarity"
      FROM "DocumentChunk" c
      INNER JOIN "Document" d ON d."id" = c."documentId"
      WHERE d."userId" = ${params.userId}
        AND d."status" = 'COMPLETED'
        AND c."documentId" = ANY(${params.documentIds}::text[])
        AND c."embedding" IS NOT NULL
        AND c."embeddingModel" = ${params.embeddingModel}
      ORDER BY c."embedding" <=> ${vectorLiteral}::vector
      LIMIT ${params.topK}
    `;
  },

  /**
   * User-isolated PostgreSQL full-text search fallback/hybrid leg.
   */
  async searchByFullText(params: {
    userId: string;
    documentIds: string[];
    query: string;
    topK: number;
  }): Promise<FtsSearchRow[]> {
    if (params.documentIds.length === 0 || !params.query.trim()) return [];

    return prisma.$queryRaw<FtsSearchRow[]>`
      SELECT
        c."id",
        c."documentId",
        c."pageNumber",
        c."chunkIndex",
        c."content",
        c."tokenCount",
        ts_rank_cd(
          to_tsvector('english', c."content"),
          websearch_to_tsquery('english', ${params.query})
        )::float8 AS "rank"
      FROM "DocumentChunk" c
      INNER JOIN "Document" d ON d."id" = c."documentId"
      WHERE d."userId" = ${params.userId}
        AND d."status" = 'COMPLETED'
        AND c."documentId" = ANY(${params.documentIds}::text[])
        AND to_tsvector('english', c."content") @@ websearch_to_tsquery('english', ${params.query})
      ORDER BY "rank" DESC
      LIMIT ${params.topK}
    `;
  },

  async countByDocument(documentId: string): Promise<number> {
    return prisma.documentChunk.count({ where: { documentId } });
  },
};
