import crypto from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { getSarvamConfig } from "@/lib/sarvam/config";
import { createSarvamChatCompletion } from "@/lib/sarvam/chat";
import { synthesizeSarvamSpeech } from "@/lib/sarvam/tts";
import { buildAudioAssetPublicId, storage } from "@/lib/storage";
import { codeToPrismaLang, prismaLangToCode } from "@/lib/auth/session";
import { AppError, Errors } from "@/lib/errors/app-error";
import type { LanguageCode } from "@/types";

function detectTextLanguage(text: string): LanguageCode {
  const bengali = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
  const devanagari = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  if (bengali >= 8 && bengali >= devanagari) return "bn-IN";
  if (devanagari >= 8 && devanagari > bengali) return "hi-IN";
  return "en-IN";
}

function targetLanguageLabel(language: LanguageCode): string {
  if (language === "bn-IN") {
    return "natural spoken Bengali (বাংলা script). Preserve important English technical terms, formulas, and acronyms (like DBMS, 1NF, 2NF, 3NF, ACID) where helpful, and avoid markdown bullets or symbols.";
  }
  if (language === "hi-IN") {
    return "natural spoken Hindi (हिन्दी Devanagari script). Preserve important English technical terms, formulas, and acronyms where helpful, and avoid markdown bullets or symbols.";
  }
  return "clear, natural spoken academic English. Avoid markdown bullets or symbols.";
}

async function translateExplanationForSpeech(
  text: string,
  targetLanguage: LanguageCode,
  maxChars: number
): Promise<string> {
  const completion = await createSarvamChatCompletion({
    temperature: 0.2,
    maxTokens: 2048,
    reasoningEffort: "none",
    messages: [
      {
        role: "system",
        content:
          "You translate and adapt educational explanations for text-to-speech playback. Stay completely faithful to the source facts—do not invent or omit key concepts. Output ONLY the translated spoken prose with no quotes, markdown, or intro labels.",
      },
      {
        role: "user",
        content: `Rewrite the following explanation in ${targetLanguageLabel(targetLanguage)} Keep it concise (under ${maxChars - 100} characters) and ready to be read aloud naturally:\n\n${text}`,
      },
    ],
  });

  const translated = completion.content.trim();
  return translated || text;
}

function normalizeTextForTts(raw: string, maxChars: number): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#*_`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxChars) return cleaned;

  const sliced = cleaned.slice(0, maxChars);
  const lastStop = Math.max(
    sliced.lastIndexOf("."),
    sliced.lastIndexOf("।"),
    sliced.lastIndexOf("?"),
    sliced.lastIndexOf("!")
  );
  return lastStop > maxChars * 0.6 ? sliced.slice(0, lastStop + 1) : sliced;
}

/**
 * Reads exact duration from a standard PCM WAV buffer header.
 */
function parseWavDurationSeconds(buffer: Buffer): number {
  if (buffer.byteLength < 44) return 0;
  if (
    buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
    buffer.subarray(8, 12).toString("ascii") !== "WAVE"
  ) {
    return 0;
  }
  const byteRate = buffer.readUInt32LE(28);
  if (!byteRate) return 0;

  // Locate `data` subchunk cleanly
  let offset = 12;
  while (offset + 8 <= buffer.byteLength) {
    const chunkId = buffer.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = buffer.readUInt32LE(offset + 4);
    if (chunkId === "data") {
      return Math.max(1, Math.round(chunkSize / byteRate));
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return Math.max(1, Math.round((buffer.byteLength - 44) / byteRate));
}

/**
 * Estimates duration from RIFF WAV header or compressed MP3 byte size (~128 kbps / 16 KB/s).
 */
function estimateAudioDurationSeconds(buffer: Buffer, mimeType: string): number {
  if (mimeType === "audio/wav") {
    const wavSec = parseWavDurationSeconds(buffer);
    if (wavSec > 0) return wavSec;
  }
  if (buffer.byteLength === 0) return 0;
  return Math.max(1, Math.round(buffer.byteLength / 16_000));
}

export const audioService = {
  async generateOrGetCached(params: {
    userId: string;
    text?: string;
    language: LanguageCode;
    speaker?: string;
    sourceType: "CHAT_MESSAGE" | "SUMMARY" | "CUSTOM_TEXT";
    documentId?: string;
    messageId?: string;
    summaryId?: string;
    sourceAudioId?: string;
    title?: string;
    deferPersist?: (task: () => Promise<void>) => void;
  }) {
    let sourceText = params.text?.trim() ?? "";
    let documentId = params.documentId;
    let messageId = params.messageId;
    let summaryId = params.summaryId;
    let sourceType = params.sourceType;
    let title = params.title?.trim() ?? "";
    let declaredSourceLang: LanguageCode | null = null;

    // Resolve authoritative source record when switching language from an existing audio asset
    if (!messageId && !summaryId && params.sourceAudioId) {
      const origin = await prisma.audioAsset.findFirst({
        where: { id: params.sourceAudioId, userId: params.userId },
      });
      if (!origin) throw Errors.notFound("Source audio clip not found.");
      if (origin.messageId) {
        messageId = origin.messageId;
        sourceType = "CHAT_MESSAGE";
      } else if (origin.summaryId) {
        summaryId = origin.summaryId;
        sourceType = "SUMMARY";
      } else if (origin.sourceText) {
        sourceText = origin.sourceText;
        sourceType = "CUSTOM_TEXT";
        declaredSourceLang = prismaLangToCode(origin.language);
      } else {
        throw new AppError(
          "CUSTOM_AUDIO_NO_SOURCE",
          "This older custom clip wasn't saved with its source text. Re-create it once using Generate Audio to enable instant language switching.",
          400
        );
      }
      title ||= origin.title;
    }

    // Load authoritative source text from DB when referencing owned summary/message
    if (summaryId) {
      const summary = await prisma.summary.findFirst({
        where: { id: summaryId, userId: params.userId },
      });
      if (!summary) throw Errors.notFound("Summary not found.");
      sourceText = `${summary.title}. ${summary.content}`;
      documentId = summary.documentId;
      declaredSourceLang = prismaLangToCode(summary.language);
      title ||= summary.title;
    } else if (messageId) {
      const msg = await prisma.message.findFirst({
        where: { id: messageId, conversation: { userId: params.userId } },
        include: { conversation: { select: { documentId: true, title: true } } },
      });
      if (!msg) throw Errors.notFound("Chat message not found.");
      sourceText = msg.content;
      documentId = msg.conversation.documentId;
      declaredSourceLang = prismaLangToCode(msg.language);
      title ||= `AI Explanation: ${msg.conversation.title}`;
    } else if (documentId) {
      const doc = await prisma.document.findFirst({
        where: { id: documentId, userId: params.userId },
        select: { id: true },
      });
      if (!doc) throw Errors.notFound("Document not found.");
    }

    const config = getSarvamConfig();
    const rawNormalizedText = normalizeTextForTts(
      sourceText,
      config.limits.ttsMaxChars
    );
    if (!rawNormalizedText) {
      throw Errors.validation("Provide non-empty text to convert to speech.");
    }

    const model = config.models.tts;
    const speaker =
      params.speaker?.trim() ||
      (model === "bulbul:v4-flash"
        ? config.models.ttsSpeakersByLanguage[params.language]
        : config.models.ttsDefaultSpeaker);

    const sourceTextHash = crypto
      .createHash("sha256")
      .update(rawNormalizedText)
      .digest("hex");
    const cacheKey = crypto
      .createHash("sha256")
      .update(`${params.userId}:${sourceTextHash}:${params.language}:${speaker}:${model}`)
      .digest("hex");

    // Reuse cached authenticated Cloudinary audio — NEVER regenerate unnecessarily
    const cached = await prisma.audioAsset.findUnique({ where: { cacheKey } });
    if (cached && cached.status === "READY" && cached.cloudinaryPublicId) {
      return { audio: cached, cached: true, inlineAudioUrl: null as string | null };
    }

    // Detect actual script language and translate if it differs from the requested voice language
    const scriptLang = detectTextLanguage(rawNormalizedText);
    const effectiveSourceLang =
      scriptLang !== "en-IN" ? scriptLang : declaredSourceLang ?? scriptLang;

    const spokenText =
      effectiveSourceLang !== params.language
        ? normalizeTextForTts(
            await translateExplanationForSpeech(
              rawNormalizedText,
              params.language,
              config.limits.ttsMaxChars
            ),
            config.limits.ttsMaxChars
          )
        : rawNormalizedText;

    // 1. Synthesize compressed MP3 speech via Sarvam Bulbul (~65% smaller than WAV)
    const ttsResult = await synthesizeSarvamSpeech({
      text: spokenText,
      languageCode: params.language,
      speaker,
      model,
    });

    const audioBuffer = Buffer.from(ttsResult.audioBase64, "base64");
    const audioFormat = ttsResult.format || (ttsResult.mimeType === "audio/mpeg" ? "mp3" : "wav");
    const durationSeconds = estimateAudioDurationSeconds(audioBuffer, ttsResult.mimeType);
    const audioId = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    const publicId = buildAudioAssetPublicId(params.userId, audioId);
    const safeTitle = (title || spokenText.slice(0, 60)).slice(0, 140);
    const prismaLang = codeToPrismaLang(params.language);
    const inlineAudioUrl = `data:${ttsResult.mimeType};base64,${ttsResult.audioBase64}`;

    // 2. Upload privately to Cloudinary (`resource_type: "video"`) & persist metadata in Neon
    const persistTask = async () => {
      const uploaded = await storage.upload({
        publicId,
        body: audioBuffer,
        resourceType: "video",
        deliveryType: "authenticated",
        format: audioFormat,
        expectedUserId: params.userId,
        tags: ["sunodocs", "audio", "bulbul"],
      });

      try {
        return await prisma.audioAsset.upsert({
          where: { cacheKey },
          create: {
            id: audioId,
            userId: params.userId,
            documentId: documentId ?? null,
            messageId: messageId ?? null,
            summaryId: summaryId ?? null,
            title: safeTitle,
            sourceType,
            sourceText: sourceType === "CUSTOM_TEXT" ? rawNormalizedText : null,
            sourceTextHash,
            language: prismaLang,
            voiceSpeaker: ttsResult.speaker,
            modelVersion: ttsResult.model,
            cacheKey,
            storageProvider: "CLOUDINARY",
            cloudinaryPublicId: uploaded.publicId,
            cloudinaryResourceType: uploaded.resourceType,
            cloudinaryFormat: uploaded.format || audioFormat,
            mimeType: ttsResult.mimeType,
            durationSeconds: uploaded.durationSeconds ?? durationSeconds,
            fileSizeBytes: audioBuffer.byteLength,
            status: "READY",
          },
          update: {
            cloudinaryPublicId: uploaded.publicId,
            cloudinaryResourceType: uploaded.resourceType,
            cloudinaryFormat: uploaded.format || audioFormat,
            mimeType: ttsResult.mimeType,
            fileSizeBytes: audioBuffer.byteLength,
            durationSeconds: uploaded.durationSeconds ?? durationSeconds,
            status: "READY",
            errorMessage: null,
          },
        });
      } catch (dbError) {
        await storage
          .delete({
            publicId: uploaded.publicId,
            resourceType: uploaded.resourceType,
            deliveryType: "authenticated",
            expectedUserId: params.userId,
          })
          .catch(() => {});
        throw dbError;
      }
    };

    // When caller supplies deferPersist (e.g. Next.js `after()` in voice Q&A), return inline audio
    // right away (~1.8s faster) and upload/persist right after the HTTP response flushes.
    if (params.deferPersist) {
      params.deferPersist(async () => {
        try {
          await persistTask();
        } catch (err) {
          console.error(
            "[AUDIO_DEFERRED_PERSIST_WARN]",
            err instanceof Error ? err.message : err
          );
        }
      });

      return {
        audio: {
          id: audioId,
          userId: params.userId,
          documentId: documentId ?? null,
          messageId: messageId ?? null,
          summaryId: summaryId ?? null,
          title: safeTitle,
          sourceType,
          sourceTextHash,
          language: prismaLang,
          voiceSpeaker: ttsResult.speaker,
          modelVersion: ttsResult.model,
          cacheKey,
          storageProvider: "CLOUDINARY" as const,
          cloudinaryPublicId: publicId,
          cloudinaryResourceType: "video",
          cloudinaryFormat: audioFormat,
          mimeType: ttsResult.mimeType,
          durationSeconds,
          fileSizeBytes: audioBuffer.byteLength,
          status: "READY" as const,
          createdAt: new Date(),
        },
        cached: false,
        inlineAudioUrl,
      };
    }

    const audio = await persistTask();
    return { audio, cached: false, inlineAudioUrl };
  },

  async listByUser(userId: string) {
    const rows = await prisma.audioAsset.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        document: { select: { id: true, title: true } },
        summary: { select: { id: true, title: true, summaryType: true } },
      },
      take: 50,
    });
    return rows.map(({ sourceText, ...rest }) => ({
      ...rest,
      canSwitchLanguage: Boolean(rest.messageId || rest.summaryId || sourceText),
    }));
  },

  async deleteAudio(audioId: string, userId: string) {
    const asset = await prisma.audioAsset.findFirst({
      where: { id: audioId, userId },
    });
    if (!asset) throw Errors.notFound("Audio asset not found.");

    await prisma.audioAsset.delete({ where: { id: asset.id } });

    if (asset.cloudinaryPublicId) {
      await storage
        .delete({
          publicId: asset.cloudinaryPublicId,
          resourceType:
            (asset.cloudinaryResourceType as "video" | "raw" | "image") ??
            "video",
          deliveryType: "authenticated",
          expectedUserId: userId,
        })
        .catch(() => {
          console.error("[AUDIO_CLEANUP_WARN]", asset.cloudinaryPublicId);
        });
    }

    return { id: asset.id, deleted: true };
  },
};
