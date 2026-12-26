import { transcribeSarvamAudio } from "@/lib/sarvam/stt";
import { chatService } from "@/services/chat.service";
import { audioService } from "@/services/audio.service";
import { AppError, Errors } from "@/lib/errors/app-error";
import type { LanguageCode } from "@/types";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB safety cap for <= 30s clips
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/aac",
  "audio/flac",
]);

function resolveSpokenLanguage(
  detectedCode: string | undefined,
  transcript: string,
  fallback: LanguageCode
): LanguageCode {
  if (
    detectedCode === "en-IN" ||
    detectedCode === "bn-IN" ||
    detectedCode === "hi-IN"
  ) {
    return detectedCode;
  }
  const devanagariCount = (transcript.match(/[\u0900-\u097F]/g) ?? []).length;
  const bengaliCount = (transcript.match(/[\u0980-\u09FF]/g) ?? []).length;
  if (devanagariCount > bengaliCount && devanagariCount >= 2) return "hi-IN";
  if (bengaliCount > devanagariCount && bengaliCount >= 2) return "bn-IN";
  return fallback;
}

export const voiceService = {
  async transcribeAndAnswer(params: {
    userId: string;
    audioBuffer: Buffer;
    filename: string;
    mimeType: string;
    language: LanguageCode;
    autoDetectLanguage?: boolean;
    documentId?: string;
    conversationId?: string;
    speakAnswer?: boolean;
    deferPersist?: (task: () => Promise<void>) => void;
  }) {
    if (params.audioBuffer.byteLength === 0) {
      throw Errors.validation("The recorded audio clip is empty.");
    }
    if (params.audioBuffer.byteLength > MAX_AUDIO_BYTES) {
      throw new AppError(
        "AUDIO_TOO_LARGE",
        "Voice recording exceeds the 10 MB limit. Keep clips under 30 seconds.",
        413
      );
    }

    const baseMime = params.mimeType.split(";")[0]?.trim().toLowerCase() ?? "audio/webm";
    if (!ALLOWED_AUDIO_MIMES.has(baseMime) && !baseMime.startsWith("audio/")) {
      throw Errors.validation("Unsupported audio format.");
    }

    const useAutoDetect = params.autoDetectLanguage ?? false;
    const stt = await transcribeSarvamAudio({
      audioBuffer: params.audioBuffer,
      filename: params.filename || "voice-question.webm",
      mimeType: baseMime,
      languageCode: useAutoDetect ? "unknown" : params.language,
      mode: "codemix",
    });

    const transcript = stt.transcript.trim();
    if (!transcript) {
      throw new AppError(
        "EMPTY_TRANSCRIPT",
        "Could not detect clear speech in the recording. Please try speaking closer to the microphone.",
        422
      );
    }

    const answerLanguage = useAutoDetect
      ? resolveSpokenLanguage(stt.languageCode, transcript, params.language)
      : params.language;

    if (!params.documentId) {
      return {
        transcript,
        detectedLanguage: answerLanguage,
        chat: null,
        audio: null,
      };
    }

    const chat = await chatService.askDocument({
      userId: params.userId,
      documentId: params.documentId,
      conversationId: params.conversationId,
      question: transcript,
      language: answerLanguage,
    });

    let audio: {
      id: string;
      durationSeconds: number;
      inlineAudioUrl: string | null;
    } | null = null;
    if (params.speakAnswer && chat.message.content) {
      try {
        const tts = await audioService.generateOrGetCached({
          userId: params.userId,
          sourceType: "CHAT_MESSAGE",
          messageId: chat.message.id,
          language: answerLanguage,
          deferPersist: params.deferPersist,
        });
        audio = {
          id: tts.audio.id,
          durationSeconds: tts.audio.durationSeconds,
          inlineAudioUrl: tts.inlineAudioUrl ?? null,
        };
      } catch (err) {
        console.error(
          "[VOICE_TTS_WARN]",
          err instanceof Error ? err.message : err
        );
      }
    }

    return {
      transcript,
      detectedLanguage: answerLanguage,
      chat,
      audio,
    };
  },
};
