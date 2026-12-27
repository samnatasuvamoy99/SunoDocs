import { requireApiSession } from "@/lib/auth/session";
import { after } from "next/server";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { documentService, parseBatchMeta } from "@/services/document.service";
import { processNextVisualPage } from "@/services/visual.service";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors/app-error";

export const maxDuration = 120;

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    const snapshot = await prisma.document.findFirst({ where: { id: documentId, userId: user.id },
      select: { id: true, status: true, pageCount: true, processingError: true, processedAt: true, sarvamBatchMeta: true, _count: { select: { pages: true } } },
    });
    if (!snapshot) throw Errors.notFound("Document not found.");
    if (snapshot.status === "QUEUED" || snapshot.status === "PROCESSING") {
      after(async () => {
        const synced = await documentService.pollAndSyncStatus(documentId, user.id);
        if (synced.status === "COMPLETED") await processNextVisualPage(documentId, user.id);
      });
    }
    const batches = parseBatchMeta(snapshot.sarvamBatchMeta)?.batches ?? [];
    return apiSuccess({ id: snapshot.id, status: snapshot.status, pageCount: snapshot.pageCount,
      processingError: snapshot.processingError, processedAt: snapshot.processedAt, extractedPagesCount: snapshot._count.pages,
      batchesTotal: batches.length, batchesCompleted: batches.filter(batch => ["completed", "partially_completed"].includes(batch.status.toLowerCase())).length });
  } catch (error) {
    return handleApiError(error);
  }
}
