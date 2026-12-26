import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { researchService } from "@/services/research.service";

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const [sessions, providerStatus] = await Promise.all([
      researchService.listHistory(user.id),
      Promise.resolve(researchService.getProviderStatus()),
    ]);
    return apiSuccess({ sessions, providerStatus });
  } catch (error) {
    return handleApiError(error);
  }
}
