import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { assertDocumentOwnership, requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";

const bookmarkSchema = z.object({
  pageNumber: z.number().int().min(1),
  label: z.string().trim().max(120).optional(),
  note: z.string().trim().max(1000).optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    await assertDocumentOwnership(documentId, user.id);

    const bookmarks = await prisma.bookmark.findMany({
      where: { documentId, userId: user.id },
      orderBy: { pageNumber: "asc" },
    });
    return apiSuccess(bookmarks);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    await assertDocumentOwnership(documentId, user.id);

    const raw = await request.json();
    const parsed = bookmarkSchema.parse(raw);

    const bookmark = await prisma.bookmark.upsert({
      where: {
        userId_documentId_pageNumber: {
          userId: user.id,
          documentId,
          pageNumber: parsed.pageNumber,
        },
      },
      create: {
        userId: user.id,
        documentId,
        pageNumber: parsed.pageNumber,
        label: parsed.label ?? `Page ${parsed.pageNumber}`,
        note: parsed.note,
      },
      update: {
        ...(parsed.label !== undefined ? { label: parsed.label } : {}),
        ...(parsed.note !== undefined ? { note: parsed.note } : {}),
      },
    });
    return apiSuccess(bookmark, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    await assertDocumentOwnership(documentId, user.id);

    const { searchParams } = new URL(request.url);
    const pageNumber = Number(searchParams.get("pageNumber"));
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      return apiSuccess({ deleted: false });
    }

    await prisma.bookmark.deleteMany({
      where: { userId: user.id, documentId, pageNumber },
    });
    return apiSuccess({ deleted: true, pageNumber });
  } catch (error) {
    return handleApiError(error);
  }
}
