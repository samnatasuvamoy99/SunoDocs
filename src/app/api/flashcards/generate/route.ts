import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { flashcardGenerateSchema } from "@/lib/validation/schemas";
import { flashcardService } from "@/services/flashcard.service";

export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("generate", user.id);

    const raw = await request.json();
    const parsed = flashcardGenerateSchema.parse(raw);

    const cards = await flashcardService.generate({
      userId: user.id,
      ...parsed,
    });

    return apiSuccess(cards, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
