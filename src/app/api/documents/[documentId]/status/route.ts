import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { documentService } from "@/services/document.service";

export const maxDuration = 60;

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    const status = await documentService.pollAndSyncStatus(documentId, user.id);
    return apiSuccess(status);
  } catch (error) {
    return handleApiError(error);
  }
}
