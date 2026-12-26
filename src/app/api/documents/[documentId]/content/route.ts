import { prisma } from "@/lib/db/prisma";
import { assertDocumentOwnership, requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    await assertDocumentOwnership(documentId, user.id);

    const pages = await prisma.documentPage.findMany({
      where: { documentId },
      orderBy: { pageNumber: "asc" },
      select: {
        id: true,
        pageNumber: true,
        content: true,
        markdown: true,
        tokenCount: true,
        hasImages: true,
      },
    });

    return apiSuccess({ documentId, pages });
  } catch (error) {
    return handleApiError(error);
  }
}
