import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { examService } from "@/services/exam.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { examId } = await context.params;
    const attempt = await examService.startAttempt(examId, user.id);
    return apiSuccess(attempt, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
