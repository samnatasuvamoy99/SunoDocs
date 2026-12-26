import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { documentService } from "@/services/document.service";

export const maxDuration = 60;

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("upload", user.id);
    const { documentId } = await context.params;
    const updated = await documentService.retryProcessing(documentId, user.id);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
