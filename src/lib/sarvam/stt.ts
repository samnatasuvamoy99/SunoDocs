import { getSarvamConfig } from "./config";
import { sarvamFetch } from "./client";
import { SarvamError } from "./errors";
import type { SarvamSttRequest, SarvamSttResult } from "./types";

interface RawSttResponse {
  transcript?: string;
  language_code?: string;
}

/**
 * Transcribes short audio (<= 30s) via Sarvam Saaras (`POST /speech-to-text`).
 */
export async function transcribeSarvamAudio(
  request: SarvamSttRequest
): Promise<SarvamSttResult> {
  const config = getSarvamConfig();
  const model = request.model ?? config.models.stt;
  const form = new FormData();

  const arrayBuffer = request.audioBuffer.buffer.slice(
    request.audioBuffer.byteOffset,
    request.audioBuffer.byteOffset + request.audioBuffer.byteLength
  ) as ArrayBuffer;

  form.append(
    "file",
    new Blob([arrayBuffer], { type: request.mimeType }),
    request.filename
  );
  form.append("model", model);
  form.append("mode", request.mode ?? "transcribe");
  if (request.languageCode) {
    form.append("language_code", request.languageCode);
  }

  const raw = await sarvamFetch<RawSttResponse>(config.endpoints.speechToText, {
    method: "POST",
    body: form,
    timeoutMs: config.timeoutsMs.stt,
  });

  if (typeof raw.transcript !== "string") {
    throw new SarvamError(
      "INVALID_RESPONSE",
      "Sarvam Saaras returned an invalid transcription response."
    );
  }

  return {
    transcript: raw.transcript,
    languageCode: raw.language_code,
  };
}
