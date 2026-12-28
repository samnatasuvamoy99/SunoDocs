import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { quizService } from "@/services/quiz.service";
import { publicQuiz } from "@/lib/adaptive/quiz-view";

export async function GET(
  request: Request,
  context: { params: Promise<{ quizId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { quizId } = await context.params;
    const quiz = await quizService.getById(quizId, user.id);
    return apiSuccess(publicQuiz(quiz));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ quizId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { quizId } = await context.params;
    const res = await quizService.deleteQuiz(quizId, user.id);
    return apiSuccess(res);
  } catch (error) {
    return handleApiError(error);
  }
}
