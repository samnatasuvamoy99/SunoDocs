import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";
import { chatRepository } from "@/repositories/chat.repository";

export async function GET(
  request: Request,
  context: { params: Promise<{ conversationId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { conversationId } = await context.params;
    const conversation = await chatRepository.getConversationWithMessages(
      conversationId,
      user.id
    );
    if (!conversation) throw Errors.notFound("Conversation not found.");
    return apiSuccess(conversation);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ conversationId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { conversationId } = await context.params;
    const deleted = await chatRepository.deleteConversation(
      conversationId,
      user.id
    );
    if (!deleted) throw Errors.notFound("Conversation not found.");
    return apiSuccess({ id: conversationId, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
