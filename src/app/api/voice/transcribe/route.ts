import { after } from "next/server";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { voiceService } from "@/services/voice.service";
import type { LanguageCode } from "@/types";

export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("stt", user.id);

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw Errors.validation("Please provide an audio recording file.");
    }

    const langRaw = formData.get("language");
    const autoDetectLanguage = langRaw === "auto" || !langRaw;
    const language: LanguageCode =
      langRaw === "bn-IN" || langRaw === "hi-IN" || langRaw === "en-IN"
        ? langRaw
        : user.languageCode;
    const documentIdRaw = formData.get("documentId");
    const conversationIdRaw = formData.get("conversationId");
    const speakAnswer = formData.get("speakAnswer") === "true";

    const audioBuffer = Buffer.from(await file.arrayBuffer());
    const result = await voiceService.transcribeAndAnswer({
      userId: user.id,
      audioBuffer,
      filename: file.name || "voice-question.webm",
      mimeType: file.type || "audio/webm",
      language,
      autoDetectLanguage,
      documentId:
        typeof documentIdRaw === "string" && documentIdRaw.trim()
          ? documentIdRaw.trim()
          : undefined,
      conversationId:
        typeof conversationIdRaw === "string" && conversationIdRaw.trim()
          ? conversationIdRaw.trim()
          : undefined,
      speakAnswer,
      deferPersist: (task) => after(task),
    });

    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
