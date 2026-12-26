import type { DocumentStatus } from "@prisma/client";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { documentRepository } from "@/repositories/document.repository";

const VALID_STATUSES = new Set<string>([
  "ALL",
  "UPLOADED",
  "QUEUED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const { searchParams } = new URL(request.url);

    const search = searchParams.get("search") ?? undefined;
    const rawStatus = (searchParams.get("status") ?? "ALL").toUpperCase();
    const status = (VALID_STATUSES.has(rawStatus) ? rawStatus : "ALL") as
      | DocumentStatus
      | "ALL";
    const rawSort = searchParams.get("sort") ?? "newest";
    const sort =
      rawSort === "oldest" || rawSort === "title" || rawSort === "recent"
        ? rawSort
        : "newest";
    const page = Number(searchParams.get("page") ?? 1) || 1;
    const limit = Number(searchParams.get("limit") ?? 20) || 20;

    const result = await documentRepository.listByUser({
      userId: user.id,
      search,
      status,
      sort,
      page,
      limit,
    });

    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
