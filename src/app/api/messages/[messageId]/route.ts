import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";
import { chatRepository } from "@/repositories/chat.repository";

const patchSchema = z.object({
  isSaved: z.boolean(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { messageId } = await context.params;
    const raw = await request.json();
    const parsed = patchSchema.parse(raw);

    const updated = await chatRepository.setMessageSaved(
      messageId,
      user.id,
      parsed.isSaved
    );
    if (!updated) throw Errors.notFound("Message not found.");
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
