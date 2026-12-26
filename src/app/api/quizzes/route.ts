import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { quizService } from "@/services/quiz.service";

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const quizzes = await quizService.listByUser(user.id);
    return apiSuccess(quizzes);
  } catch (error) {
    return handleApiError(error);
  }
}
