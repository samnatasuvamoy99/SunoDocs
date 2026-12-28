import { z } from "zod";
import { after } from "next/server";
import { refreshLearningEvidence } from "@/services/learning-events.service";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { flashcardService } from "@/services/flashcard.service";

const patchSchema = z.object({
  status: z.enum(["NEW", "LEARNING", "REVISION", "KNOWN"]).optional(),
  quality: z.number().int().min(0).max(5).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ flashcardId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { flashcardId } = await context.params;
    const raw = await request.json();
    const parsed = patchSchema.parse(raw);

    const updated = await flashcardService.reviewFlashcard({
      flashcardId,
      userId: user.id,
      status: parsed.status,
      quality: parsed.quality,
    });
    after(() => refreshLearningEvidence(user.id));
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ flashcardId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { flashcardId } = await context.params;
    const res = await flashcardService.deleteFlashcard(flashcardId, user.id);
    return apiSuccess(res);
  } catch (error) {
    return handleApiError(error);
  }
}
