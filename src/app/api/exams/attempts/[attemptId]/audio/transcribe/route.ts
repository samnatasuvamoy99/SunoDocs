import { prisma } from "@/lib/db/prisma";
import { requireApiSession, prismaLangToCode } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { AppError, Errors } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { transcribeSarvamAudio } from "@/lib/sarvam/stt";

export const maxDuration = 60;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("stt", user.id);
    const { attemptId } = await context.params;

    const attempt = await prisma.examAttempt.findFirst({
      where: { id: attemptId, userId: user.id },
      include: { exam: { select: { language: true } } },
    });
    if (!attempt) throw Errors.notFound("Exam attempt not found.");

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw Errors.validation("Please record an audio answer first.");
    }

    const buf = Buffer.from(await file.arrayBuffer());
    if (buf.byteLength === 0) throw Errors.validation("Empty audio recording.");
    if (buf.byteLength > MAX_AUDIO_BYTES) {
      throw new AppError("AUDIO_TOO_LARGE", "Audio clip exceeds 10 MB limit (keep under 30s).", 413);
    }

    const baseMime = (file.type || "audio/webm").split(";")[0]?.trim().toLowerCase() ?? "audio/webm";
    const langHint = formData.get("language");
    const useAuto = langHint === "auto";
    const fallbackLang = prismaLangToCode(attempt.exam.language);

    const stt = await transcribeSarvamAudio({
      audioBuffer: buf,
      filename: file.name || "viva-answer.webm",
      mimeType: baseMime,
      languageCode: useAuto ? "unknown" : fallbackLang,
      mode: "codemix",
    });

    const transcript = stt.transcript.trim();
    if (!transcript) {
      throw new AppError(
        "UNCERTAIN_TRANSCRIPT",
        "Could not hear a clear answer. Please retry recording closer to the microphone.",
        422
      );
    }

    // Raw audio buffer is NOT stored — only the confirmed transcript persists later
    return apiSuccess({
      transcript,
      detectedLanguage: stt.languageCode ?? fallbackLang,
      provider: "sarvam:saaras:v4",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
