import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { examService } from "@/services/exam.service";

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const history = await examService.getHistory(user.id);
    return apiSuccess(history);
  } catch (error) {
    return handleApiError(error);
  }
}
