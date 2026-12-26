import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { examGenerateSchema } from "@/lib/validation/exam-schemas";
import { examService } from "@/services/exam.service";

export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("exam", user.id);
    const parsed = examGenerateSchema.parse(await request.json());
    const exam = await examService.generateExam(user.id, parsed);
    return apiSuccess(exam, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
