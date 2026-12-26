import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { evaluateAudioAnswerSchema } from "@/lib/validation/exam-schemas";
import { examService } from "@/services/exam.service";

export const maxDuration = 60;

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("exam", user.id);
    const { attemptId } = await context.params;
    const parsed = evaluateAudioAnswerSchema.parse(await request.json());
    const evaluation = await examService.evaluateSingleAudioAnswer({
      attemptId,
      userId: user.id,
      questionId: parsed.questionId,
      transcript: parsed.transcript,
      audioProvider: parsed.audioProvider,
    });
    return apiSuccess(evaluation);
  } catch (error) {
    return handleApiError(error);
  }
}
