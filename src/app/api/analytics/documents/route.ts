import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { analyticsRepository } from "@/repositories/analytics.repository";

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const data = await analyticsRepository.getDocumentsBreakdown(user.id);
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}
