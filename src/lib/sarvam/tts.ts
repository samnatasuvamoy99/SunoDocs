import { getSarvamConfig } from "./config";
import { sarvamFetch } from "./client";
import { SarvamError } from "./errors";
import type { SarvamAudioCodec, SarvamTtsRequest, SarvamTtsResult } from "./types";

const CODEC_MIME_TYPES: Record<SarvamAudioCodec, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aac: "audio/aac",
  opus: "audio/ogg",
  flac: "audio/flac",
};

interface RawTtsResponse {
  audios?: string[];
  request_id?: string;
}

/**
 * Converts text (up to 2,500 chars) to speech via Sarvam Bulbul (`POST /text-to-speech`).
 * Defaults to compressed MP3 (22.05 kHz) — ~65% smaller and faster than WAV.
 */
export async function synthesizeSarvamSpeech(
  request: SarvamTtsRequest
): Promise<SarvamTtsResult> {
  const config = getSarvamConfig();

  if (request.text.length > config.limits.ttsMaxChars) {
    throw new SarvamError(
      "BAD_REQUEST",
      `TTS input exceeds ${config.limits.ttsMaxChars} character limit.`,
      { statusCode: 400 }
    );
  }

  const model = request.model ?? config.models.tts;
  const outputAudioCodec: SarvamAudioCodec = request.outputAudioCodec ?? "mp3";
  const speechSampleRate = request.speechSampleRate ?? 22050;
  const speaker =
    request.speaker ??
    (model === "bulbul:v4-flash"
      ? config.models.ttsSpeakersByLanguage[request.languageCode]
      : config.models.ttsDefaultSpeaker);

  const raw = await sarvamFetch<RawTtsResponse>(config.endpoints.textToSpeech, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    timeoutMs: config.timeoutsMs.tts,
    body: JSON.stringify({
      text: request.text,
      language_code: request.languageCode,
      model,
      speaker,
      output_audio_codec: outputAudioCodec,
      speech_sample_rate: speechSampleRate,
    }),
  });

  const audioBase64 = raw.audios?.[0];
  if (!audioBase64) {
    throw new SarvamError(
      "INVALID_RESPONSE",
      "Sarvam Bulbul did not return audio data."
    );
  }

  return {
    audioBase64,
    mimeType: CODEC_MIME_TYPES[outputAudioCodec] ?? "audio/mpeg",
    format: outputAudioCodec,
    model,
    speaker,
  };
}
