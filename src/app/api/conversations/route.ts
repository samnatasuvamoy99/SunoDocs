import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { chatRepository } from "@/repositories/chat.repository";

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get("documentId") ?? undefined;
    const conversations = await chatRepository.listConversations(
      user.id,
      documentId
    );
    return apiSuccess(conversations);
  } catch (error) {
    return handleApiError(error);
  }
}
