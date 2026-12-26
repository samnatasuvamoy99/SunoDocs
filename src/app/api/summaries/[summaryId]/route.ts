import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { summaryService } from "@/services/summary.service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ summaryId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { summaryId } = await context.params;
    const res = await summaryService.deleteSummary(summaryId, user.id);
    return apiSuccess(res);
  } catch (error) {
    return handleApiError(error);
  }
}
