import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { examService } from "@/services/exam.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { attemptId } = await context.params;
    const attempt = await examService.getAttempt(attemptId, user.id);
    return apiSuccess(attempt);
  } catch (error) {
    return handleApiError(error);
  }
}
