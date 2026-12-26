import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { saveExamAnswerSchema } from "@/lib/validation/exam-schemas";
import { examService } from "@/services/exam.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { attemptId } = await context.params;
    const parsed = saveExamAnswerSchema.parse(await request.json());
    const saved = await examService.saveAnswer(attemptId, user.id, parsed);
    return apiSuccess(saved);
  } catch (error) {
    return handleApiError(error);
  }
}
