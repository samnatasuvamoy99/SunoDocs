import { getSarvamConfig } from "./config";
import { sarvamFetch } from "./client";
import { SarvamError } from "./errors";
import type { SarvamTranslateRequest, SarvamTranslateResult } from "./types";

interface RawTranslateResponse {
  translated_text?: string;
  source_language_code?: string;
  request_id?: string;
}

/**
 * Translates text via Sarvam Translate (`POST /translate`).
 */
export async function translateSarvamText(
  request: SarvamTranslateRequest
): Promise<SarvamTranslateResult> {
  const config = getSarvamConfig();
  const model = request.model ?? config.models.translate;

  const raw = await sarvamFetch<RawTranslateResponse>(
    config.endpoints.translate,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      timeoutMs: config.timeoutsMs.translate,
      body: JSON.stringify({
        input: request.input,
        source_language_code: request.sourceLanguageCode,
        target_language_code: request.targetLanguageCode,
        model,
      }),
    }
  );

  if (typeof raw.translated_text !== "string") {
    throw new SarvamError(
      "INVALID_RESPONSE",
      "Sarvam Translate returned an invalid response."
    );
  }

  return {
    translatedText: raw.translated_text,
    sourceLanguageCode: raw.source_language_code ?? request.sourceLanguageCode,
    requestId: raw.request_id,
  };
}
