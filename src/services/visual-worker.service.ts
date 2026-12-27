import { prisma } from "@/lib/db/prisma";
import { processNextVisualPage } from "./visual.service";
import { documentService } from "./document.service";

/** Database-backed discovery continues ingestion and visuals without a browser session. */
export async function runVisualWorkerBatch(limit = 5) {
  const scope = process.env.VISUAL_WORKER_DOCUMENT_ID ? { id: process.env.VISUAL_WORKER_DOCUMENT_ID } : {};
  const extracting = await prisma.document.findMany({
    where: { ...scope, status: { in: ["QUEUED", "PROCESSING"] } },
    orderBy: { updatedAt: "asc" }, take: limit, select: { id: true, userId: true },
  });
  for (const doc of extracting) {
    try { await documentService.pollAndSyncStatus(doc.id, doc.userId); }
    catch { console.error("[WORKER_EXTRACTION_FAILED]", doc.id); }
  }
  const documents = await prisma.document.findMany({
    where: { ...scope, status: "COMPLETED", pages: { some: { OR: [
      { visualStatus: { in: ["PENDING", "FAILED"] }, visualAttempts: { lt: 3 } },
      { visualStatus: "PROCESSING", updatedAt: { lt: new Date(Date.now() - 120_000) } },
    ] } } },
    orderBy: { updatedAt: "asc" }, take: limit, select: { id: true, userId: true },
  });
  for (const doc of documents) {
    try { await processNextVisualPage(doc.id, doc.userId); }
    catch { console.error("[WORKER_VISUAL_FAILED]", doc.id); }
    // Rotate discovery fairly when several documents need processing.
    await prisma.document.updateMany({ where: { id: doc.id }, data: { updatedAt: new Date() } });
  }
  return { extractionDocuments: extracting.length, visualDocuments: documents.length };
}
