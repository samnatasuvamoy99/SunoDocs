import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { submitExamSchema } from "@/lib/validation/exam-schemas";
import { examService } from "@/services/exam.service";

export const maxDuration = 90;

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { attemptId } = await context.params;
    const raw = await request.json().catch(() => ({}));
    const parsed = submitExamSchema.parse(raw);
    const result = await examService.submitAndEvaluate(
      attemptId,
      user.id,
      parsed.idempotencyKey
    );
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
