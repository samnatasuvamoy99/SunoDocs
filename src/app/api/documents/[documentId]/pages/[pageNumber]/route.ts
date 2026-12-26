import { prisma } from "@/lib/db/prisma";
import { assertDocumentOwnership, requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string; pageNumber: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId, pageNumber } = await context.params;
    await assertDocumentOwnership(documentId, user.id);

    const num = Number(pageNumber);
    if (!Number.isInteger(num) || num < 1) {
      throw Errors.validation("Invalid page number.");
    }

    const page = await prisma.documentPage.findUnique({
      where: { documentId_pageNumber: { documentId, pageNumber: num } },
    });
    if (!page) {
      throw Errors.notFound("Extracted content for this page is not available yet.");
    }

    return apiSuccess(page);
  } catch (error) {
    return handleApiError(error);
  }
}
