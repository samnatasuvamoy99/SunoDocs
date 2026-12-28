import { PDFDocument } from "pdf-lib";
import { prisma } from "@/lib/db/prisma";
import { storage } from "@/lib/storage";
import { createSarvamEmbeddingProvider } from "@/lib/sarvam/embeddings";
import { analyzeVisualPage, shouldAnalyzeVisualPage } from "@/lib/visual/vision";
import { findAssociatedChunk } from "@/lib/visual/core";
import { VISUAL_EVIDENCE_VERSION, readVisualEvidence } from "@/lib/visual/evidence";

const MAX_ATTEMPTS = 3;
const MAX_PDF_BYTES = 20 * 1024 * 1024;

async function readPrivatePdf(doc: { cloudinaryPublicId: string; cloudinaryResourceType: string; cloudinaryFormat: string }, userId: string): Promise<PDFDocument> {
  const response = await storage.downloadStream({
    publicId: doc.cloudinaryPublicId,
    resourceType: doc.cloudinaryResourceType as "raw" | "image" | "video",
    format: doc.cloudinaryFormat,
    deliveryType: "authenticated",
    expectedUserId: userId,
  });
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        size += value.byteLength;
        if (size > MAX_PDF_BYTES) throw new Error("PDF exceeds visual processing size limit.");
        parts.push(value);
      }
    }
  } finally { reader.releaseLock(); }
  return PDFDocument.load(Buffer.concat(parts.map((part) => Buffer.from(part))));
}

/** Claims and processes one page. Repeated requests form small, durable batches. */
export async function processNextVisualPage(documentId: string, userId: string, dependencies = {
  readPdf: readPrivatePdf,
  analyze: analyzeVisualPage,
  embeddings: createSarvamEmbeddingProvider,
}): Promise<void> {
  const doc = await prisma.document.findFirst({ where: { id: documentId, userId, status: "COMPLETED" },
    select: { id: true, cloudinaryPublicId: true, cloudinaryResourceType: true, cloudinaryFormat: true } });
  if (!doc || !process.env.GEMINI_API_KEY?.trim()) return;
  await prisma.documentPage.updateMany({ where: {
    documentId, visualStatus: "PROCESSING", visualAttempts: { gte: MAX_ATTEMPTS },
    updatedAt: { lt: new Date(Date.now() - 120_000) },
  }, data: { visualStatus: "FAILED", visualError: "Visual processing timed out after repeated attempts." } });
  const unclassified = await prisma.documentPage.findMany({
    where: { documentId, visualStatus: "PENDING", visualAttempts: 0 },
    select: { id: true, hasImages: true, content: true, ocrMetadata: true },
  });
  const skipped = unclassified.filter((candidate) => !shouldAnalyzeVisualPage(candidate)).map((candidate) => candidate.id);
  if (skipped.length) {
    await prisma.documentPage.updateMany({ where: { id: { in: skipped }, visualStatus: "PENDING" }, data: { visualStatus: "SKIPPED", visualProcessedAt: new Date() } });
  }
  const active = await prisma.documentPage.count({ where: { documentId, visualStatus: "PROCESSING", updatedAt: { gte: new Date(Date.now() - 120_000) } } });
  if (active > 0) return;
  const page = await prisma.documentPage.findFirst({
    where: { documentId, visualAttempts: { lt: MAX_ATTEMPTS }, OR: [
      { visualStatus: "PENDING" },
      { visualStatus: "FAILED", visualAttempts: 1, updatedAt: { lt: new Date(Date.now() - 30_000) } },
      { visualStatus: "FAILED", visualAttempts: 2, updatedAt: { lt: new Date(Date.now() - 120_000) } },
      { visualStatus: "PROCESSING", updatedAt: { lt: new Date(Date.now() - 120_000) } },
    ] },
    orderBy: { pageNumber: "asc" },
  });
  if (!page) return;
  const claimed = await prisma.documentPage.updateMany({
    where: { id: page.id, visualStatus: page.visualStatus, visualAttempts: page.visualAttempts, updatedAt: page.updatedAt },
    data: { visualStatus: "PROCESSING", visualAttempts: { increment: 1 }, visualError: null },
  });
  if (claimed.count !== 1) return;
  if (!shouldAnalyzeVisualPage(page)) {
    await prisma.documentPage.update({ where: { id: page.id }, data: { visualStatus: "SKIPPED", visualProcessedAt: new Date() } });
    return;
  }
  try {
    const pdf = await dependencies.readPdf(doc, userId);
    const result = await dependencies.analyze({ pdf, pageNumber: page.pageNumber, surroundingText: page.content });
    const chunks = await prisma.documentChunk.findMany({ where: { documentId, pageNumber: page.pageNumber }, select: { id: true, content: true } });
    const provider = dependencies.embeddings();
    let vectors: number[][] = [];
    if (result.elements.length) {
      try {
        vectors = await provider.embedTexts(result.elements.map((element) => element.description));
        if (vectors.some((vector) => vector.length !== 768 || vector.some((value) => !Number.isFinite(value)))) vectors = [];
      } catch { vectors = []; }
    }
    await prisma.$transaction(async (tx) => {
      // Fence an expired worker out if another worker has reclaimed this page.
      const lease = await tx.documentPage.updateMany({ where: { id: page.id, visualStatus: "PROCESSING", visualAttempts: page.visualAttempts + 1 }, data: { visualError: null } });
      if (!lease.count) return;
      await tx.documentVisualElement.deleteMany({ where: { pageId: page.id } });
      for (let index = 0; index < result.elements.length; index++) {
        const element = result.elements[index];
        const matchedChunk = findAssociatedChunk(element, chunks);
        const row = await tx.documentVisualElement.create({ data: {
          documentId, pageId: page.id, pageNumber: page.pageNumber, ordinal: index,
          type: element.type,
          boundingBox: element.boundingBox,
          description: element.description,
          labels: element.labels,
          associatedChunkId: matchedChunk?.id,
          modelUsed: result.model,
          processingMetadata: { source: "original-private-pdf", pageNumber: page.pageNumber, evidenceVersion: element.evidence ? VISUAL_EVIDENCE_VERSION : 1, ...(element.evidence ? { evidence: element.evidence } : {}) },
          embeddingModel: vectors[index] ? provider.modelName : null,
        } });
        if (vectors[index]) {
          const literal = `[${vectors[index].join(",")}]`;
          await tx.$executeRaw`UPDATE "DocumentVisualElement" SET "embedding" = ${literal}::vector WHERE "id" = ${row.id}`;
        }
      }
      await tx.documentPage.update({ where: { id: page.id }, data: { visualStatus: "COMPLETED", visualProcessedAt: new Date(), visualError: null } });
    }, { timeout: 30000, maxWait: 10000 });
  } catch (error) {
    await prisma.documentPage.updateMany({ where: { id: page.id, visualStatus: "PROCESSING", visualAttempts: page.visualAttempts + 1 }, data: {
      visualStatus: "FAILED",
      visualError: error instanceof Error ? error.message.slice(0, 500) : "Visual processing failed.",
    } });
  }
}

export async function getVisualProgress(documentId: string, userId: string) {
  const doc = await prisma.document.findFirst({ where: { id: documentId, userId }, select: { id: true } });
  if (!doc) return null;
  const pages = await prisma.documentPage.findMany({ where: { documentId }, select: { visualStatus: true, visualAttempts: true, hasImages: true, content: true, ocrMetadata: true } });
  const eligible = pages.filter(shouldAnalyzeVisualPage);
  const [legacy] = await prisma.$queryRaw<Array<{ count: number }>>`SELECT COUNT(*)::int AS "count" FROM "DocumentVisualElement" WHERE "documentId" = ${documentId} AND COALESCE("processingMetadata"->>'evidenceVersion', '') <> ${String(VISUAL_EVIDENCE_VERSION)}`;
  return {
    total: eligible.length,
    completed: eligible.filter((page) => page.visualStatus === "COMPLETED" || page.visualStatus === "SKIPPED").length,
    failed: eligible.filter((page) => page.visualStatus === "FAILED" && page.visualAttempts >= MAX_ATTEMPTS).length,
    available: Boolean(process.env.GEMINI_API_KEY?.trim()),
    legacyElements: legacy.count,
  };
}

/** Reanalyze this owned document on explicit request; leave active leases alone. */
export async function refreshVisualEvidence(documentId: string, userId: string) {
  const rows = await prisma.documentVisualElement.findMany({
    where: { documentId, document: { userId } }, select: { pageId: true, processingMetadata: true },
  });
  const pageIds = [...new Set(rows.filter(row => !readVisualEvidence(row.processingMetadata)).map(row => row.pageId))];
  return prisma.documentPage.updateMany({ where: { documentId, document: { userId }, id: { in: pageIds }, visualStatus: { not: "PROCESSING" } }, data: { visualStatus: "PENDING", visualAttempts: 0, visualError: null, visualProcessedAt: null } });
}
