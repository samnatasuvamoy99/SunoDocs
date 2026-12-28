import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { createQueryEmbedding } from "@/lib/rag/query-embedding";
import type { QueryEmbedding } from "@/lib/rag/types";
import { explicitPageNumbers, fuseVisualResults, type VisualCandidate, type VisualRow } from "./core";

export async function retrieveVisualEvidence(params: {
  userId: string;
  documentIds: string[];
  query: string;
  topK?: number;
  queryEmbedding?: Promise<QueryEmbedding | null>;
  pageNumbers?: number[];
}): Promise<VisualCandidate[]> {
  if (!params.documentIds.length) return [];
  const topK = params.topK ?? 4;
  const limit = Math.max(topK * 3, 12);
  const explicit = explicitPageNumbers(params.query);
  const pages = (explicit.length ? explicit : params.pageNumbers ?? []).slice(0, 5);
  const pageFilter = pages.length ? Prisma.sql`AND v."pageNumber" = ANY(${pages}::int[])` : Prisma.empty;
  const common = Prisma.sql`
    FROM "DocumentVisualElement" v
    INNER JOIN "Document" d ON d."id" = v."documentId"
    INNER JOIN "DocumentPage" p ON p."id" = v."pageId"
    WHERE d."userId" = ${params.userId}
      AND d."status" = 'COMPLETED'
      AND p."visualStatus" = 'COMPLETED'
      AND v."documentId" = ANY(${params.documentIds}::text[])
      ${pageFilter}`;
  const fields = Prisma.sql`v."id", v."documentId", v."pageNumber", v."type", v."description", v."boundingBox", v."associatedChunkId", v."processingMetadata"`;
  const ftsTask = prisma.$queryRaw<VisualRow[]>(Prisma.sql`
    SELECT ${fields}, ts_rank_cd(to_tsvector('english', v."description"), websearch_to_tsquery('english', ${params.query}))::float8 AS "rank"
    ${common} AND to_tsvector('english', v."description") @@ websearch_to_tsquery('english', ${params.query})
    ORDER BY "rank" DESC LIMIT ${limit}`).catch(() => []);
  const pageTask = Promise.all(pages.map(page => prisma.$queryRaw<VisualRow[]>(Prisma.sql`
    SELECT ${fields} ${common} AND v."pageNumber" = ${page}
    ORDER BY v."ordinal" LIMIT ${Math.max(2, topK)}`).catch(() => []))).then(rows => rows.flat());
  let vector: VisualRow[] = [];
  try {
    const embedding = await (params.queryEmbedding ?? createQueryEmbedding(params.query));
    if (embedding) {
      const literal = `[${embedding.vector.join(",")}]`;
      vector = await prisma.$queryRaw<VisualRow[]>(Prisma.sql`
        SELECT ${fields}, (1 - (v."embedding" <=> ${literal}::vector))::float8 AS "similarity"
        ${common} AND v."embedding" IS NOT NULL AND v."embeddingModel" = ${embedding.model}
        ORDER BY v."embedding" <=> ${literal}::vector LIMIT ${limit}`);
      vector = vector.filter((row) => (row.similarity ?? 0) >= 0.65);
    }
  } catch { vector = []; }
  const [fullText, byPage] = await Promise.all([ftsTask, pageTask]);
  const fused = fuseVisualResults(vector, [...byPage, ...fullText], limit);
  if (pages.length < 2) return fused.slice(0, topK);
  const pageRepresentatives = pages.map((page) => fused.find((item) => item.pageNumber === page)).filter((item): item is VisualCandidate => Boolean(item));
  const selected = new Set(pageRepresentatives.map((item) => item.id));
  return [...pageRepresentatives, ...fused.filter((item) => !selected.has(item.id))].slice(0, Math.max(topK, pageRepresentatives.length));
}
