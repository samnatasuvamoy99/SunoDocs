import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { adaptiveRepository } from "@/repositories/adaptive.repository";
import {
  analyticsRepository,
  type AnalyticsRange,
} from "@/repositories/analytics.repository";

function parseRange(raw: string | null): AnalyticsRange {
  if (raw === "7D" || raw === "30D" || raw === "3M" || raw === "1Y") return raw;
  return "30D";
}

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const { searchParams } = new URL(request.url);
    const data = await analyticsRepository.getFullBreakdown(
      user.id,
      parseRange(searchParams.get("range"))
    );
    const knowledge = await adaptiveRepository.knowledgeSummary(user.id).catch(() => null);
    return apiSuccess({ ...data, knowledge });
  } catch (error) {
    return handleApiError(error);
  }
}
