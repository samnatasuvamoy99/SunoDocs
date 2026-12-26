import { assertDocumentOwnership, requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { summaryService } from "@/services/summary.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    await assertDocumentOwnership(documentId, user.id);
    const summaries = await summaryService.listByDocument(documentId, user.id);
    return apiSuccess(summaries);
  } catch (error) {
    return handleApiError(error);
  }
}
