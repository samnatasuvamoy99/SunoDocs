import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { audioService } from "@/services/audio.service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ audioId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { audioId } = await context.params;
    const res = await audioService.deleteAudio(audioId, user.id);
    return apiSuccess(res);
  } catch (error) {
    return handleApiError(error);
  }
}
