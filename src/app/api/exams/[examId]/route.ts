import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { examService } from "@/services/exam.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { examId } = await context.params;
    const exam = await examService.getExam(examId, user.id);
    return apiSuccess(exam);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { examId } = await context.params;
    const result = await examService.deleteExam(examId, user.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
