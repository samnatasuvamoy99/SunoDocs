import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { audioService } from "@/services/audio.service";

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const items = await audioService.listByUser(user.id);
    return apiSuccess(items);
  } catch (error) {
    return handleApiError(error);
  }
}
