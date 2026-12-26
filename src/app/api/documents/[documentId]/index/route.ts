import { assertDocumentOwnership, requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { AppError } from "@/lib/errors/app-error";
import { indexDocumentChunks } from "@/lib/rag/retrieval";

export const maxDuration = 60;

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    const doc = await assertDocumentOwnership(documentId, user.id);

    if (doc.status !== "COMPLETED") {
      throw new AppError(
        "DOCUMENT_NOT_READY",
        "Wait until document text extraction completes before indexing chunks.",
        409
      );
    }

    const result = await indexDocumentChunks(doc.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
