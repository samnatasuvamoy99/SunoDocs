import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";
import { documentRepository } from "@/repositories/document.repository";
import { documentService } from "@/services/document.service";

const patchDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title cannot be empty.")
    .max(120, "Title is too long."),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    const doc = await documentRepository.findByIdForUser(documentId, user.id);
    if (!doc) throw Errors.notFound("Document not found.");

    // Update lastOpenedAt asynchronously without blocking
    await prisma.document.update({
      where: { id: doc.id },
      data: { lastOpenedAt: new Date() },
    });

    return apiSuccess(doc);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    const raw = await request.json();
    const parsed = patchDocumentSchema.parse(raw);

    const existing = await prisma.document.findFirst({
      where: { id: documentId, userId: user.id },
      select: { id: true },
    });
    if (!existing) throw Errors.notFound("Document not found.");

    const updated = await prisma.document.update({
      where: { id: existing.id },
      data: { title: parsed.title },
    });

    return apiSuccess(updated);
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
    const result = await documentService.deleteDocument(documentId, user.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
