import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { flashcardService } from "@/services/flashcard.service";
import type { FlashcardStatus } from "@/types";

const VALID_STATUSES = new Set<string>(["NEW", "LEARNING", "REVISION", "KNOWN"]);

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get("documentId") ?? undefined;
    const rawStatus = searchParams.get("status")?.toUpperCase();
    const status =
      rawStatus && VALID_STATUSES.has(rawStatus)
        ? (rawStatus as FlashcardStatus)
        : undefined;

    const cards = await flashcardService.listByUser(user.id, documentId, status);
    return apiSuccess(cards);
  } catch (error) {
    return handleApiError(error);
  }
}
