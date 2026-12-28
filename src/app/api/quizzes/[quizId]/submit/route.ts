import { z } from "zod";
import { after } from "next/server";
import { refreshLearningEvidence } from "@/services/learning-events.service";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { quizService } from "@/services/quiz.service";

const submitSchema = z.object({
  submissionKey: z.string().uuid().optional(),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        selectedAnswer: z.string().max(10000),
      })
    )
    .min(1).max(25),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ quizId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { quizId } = await context.params;
    const raw = await request.json();
    const parsed = submitSchema.parse(raw);

    const result = await quizService.submitAttempt({
      quizId,
      userId: user.id,
      answers: parsed.answers,
      submissionKey: parsed.submissionKey,
    });
    after(() => refreshLearningEvidence(user.id));
    return apiSuccess(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
