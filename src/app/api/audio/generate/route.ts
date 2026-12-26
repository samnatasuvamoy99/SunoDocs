import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { audioService } from "@/services/audio.service";

export const maxDuration = 60;

const bodySchema = z.object({
  text: z.string().trim().max(2500).optional(),
  language: z.enum(["en-IN", "bn-IN", "hi-IN"]).default("en-IN"),
  speaker: z.string().trim().min(1).max(80).optional(),
  sourceType: z.enum(["CHAT_MESSAGE", "SUMMARY", "CUSTOM_TEXT"]),
  documentId: z.string().min(1).optional(),
  messageId: z.string().min(1).optional(),
  summaryId: z.string().min(1).optional(),
  sourceAudioId: z.string().min(1).optional(),
  title: z.string().trim().min(1).max(140).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("tts", user.id);

    const raw = await request.json();
    const parsed = bodySchema.parse(raw);

    const result = await audioService.generateOrGetCached({
      userId: user.id,
      ...parsed,
    });

    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
