import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { assertDocumentOwnership, requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";

const progressSchema = z.object({
  currentPage: z.number().int().min(1),
  addSeconds: z.number().int().min(0).max(300).optional(),
  markRead: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    const doc = await assertDocumentOwnership(documentId, user.id);

    const raw = await request.json();
    const parsed = progressSchema.parse(raw);
    const clampedPage =
      doc.pageCount > 0 ? Math.min(parsed.currentPage, doc.pageCount) : parsed.currentPage;

    const existing = await prisma.readingProgress.findUnique({
      where: { userId_documentId: { userId: user.id, documentId } },
    });

    const pagesSet = new Set<number>(existing?.pagesRead ?? []);
    if (parsed.markRead) {
      pagesSet.add(clampedPage);
    }
    const pagesRead = Array.from(pagesSet).sort((a, b) => a - b);
    const highestPageReached = Math.max(
      existing?.highestPageReached ?? 1,
      clampedPage
    );
    const totalPages = Math.max(1, doc.pageCount);
    const progressPercent = Math.min(
      100,
      Math.round((pagesRead.length / totalPages) * 100)
    );
    const readingSeconds =
      (existing?.readingSeconds ?? 0) + (parsed.addSeconds ?? 0);

    const updated = await prisma.readingProgress.upsert({
      where: { userId_documentId: { userId: user.id, documentId } },
      create: {
        userId: user.id,
        documentId,
        currentPage: clampedPage,
        highestPageReached,
        pagesRead,
        readingSeconds,
        progressPercent,
        lastReadAt: new Date(),
        completedAt: progressPercent >= 100 ? new Date() : null,
      },
      update: {
        currentPage: clampedPage,
        highestPageReached,
        pagesRead,
        readingSeconds,
        progressPercent,
        lastReadAt: new Date(),
        completedAt:
          progressPercent >= 100
            ? existing?.completedAt ?? new Date()
            : null,
      },
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
