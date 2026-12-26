import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { quizGenerateSchema } from "@/lib/validation/schemas";
import { quizService } from "@/services/quiz.service";

export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("generate", user.id);

    const raw = await request.json();
    const parsed = quizGenerateSchema.parse(raw);

    const quiz = await quizService.generate({
      userId: user.id,
      ...parsed,
    });

    return apiSuccess(quiz, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
