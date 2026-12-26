import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { chatService } from "@/services/chat.service";

export const maxDuration = 60;

const bodySchema = z.object({
  documentId: z.string().min(1),
  documentIds: z.array(z.string().min(1)).max(5).optional(),
  conversationId: z.string().min(1).optional(),
  question: z.string().trim().min(2).max(2000),
  language: z.enum(["en-IN", "bn-IN", "hi-IN"]).default("en-IN"),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("chat", user.id);

    const raw = await request.json();
    const parsed = bodySchema.parse(raw);

    const result = await chatService.askDocument({
      userId: user.id,
      documentId: parsed.documentId,
      documentIds: parsed.documentIds,
      conversationId: parsed.conversationId,
      question: parsed.question,
      language: parsed.language,
    });

    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
