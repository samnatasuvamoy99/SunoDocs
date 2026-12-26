/**
 * Centralized Sarvam AI configuration (server-side only).
 * Models verified against https://docs.sarvam.ai/api/getting-started/models
 */
export function getSarvamConfig() {
  return {
    apiKey: process.env.SARVAM_API_KEY ?? "",
    baseUrl: (process.env.SARVAM_API_BASE_URL ?? "https://api.sarvam.ai").replace(
      /\/+$/,
      ""
    ),
    models: {
      chat: process.env.SARVAM_CHAT_MODEL ?? "sarvam-105b",
      embedding: process.env.SARVAM_EMBEDDING_MODEL ?? "embeddinggemma-2",
      embeddingDimensions: Number(
        process.env.SARVAM_EMBEDDING_DIMENSIONS ?? 768
      ),
      tts: process.env.SARVAM_TTS_MODEL ?? "bulbul:v4-flash",
      ttsDefaultSpeaker:
        process.env.SARVAM_TTS_DEFAULT_SPEAKER ?? "aparna_en_edtech",
      ttsSpeakersByLanguage: {
        "en-IN": "aparna_en_edtech",
        "bn-IN": "roopa_bn_conversational",
        "hi-IN": "kavya_hi_conversational",
      } as const,
      stt: process.env.SARVAM_STT_MODEL ?? "saaras:v4",
      translate: process.env.SARVAM_TRANSLATE_MODEL ?? "mayura:v1",
    },
    endpoints: {
      chatCompletions: "/v2/chat/completions",
      embeddings: "/v2/embeddings",
      docAiParse: "/doc-ai/v1/job/parse",
      docAiStatus: (jobId: string) =>
        `/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      docAiResults: (jobId: string) =>
        `/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
      docAiDownloadUrl: (jobId: string) =>
        `/doc-ai/v1/job/${encodeURIComponent(jobId)}/download-url`,
      textToSpeech: "/text-to-speech",
      speechToText: "/speech-to-text",
      translate: "/translate",
    },
    timeoutsMs: {
      chat: 90_000,
      embeddings: 30_000,
      docAi: 45_000,
      tts: 45_000,
      stt: 30_000,
      translate: 20_000,
    },
    limits: {
      docAiPagesPerRequest: Number(process.env.DOC_AI_PAGES_PER_BATCH ?? 20),
      ttsMaxChars: 2500,
      sttMaxSeconds: 30,
      translateMaxCharsMayura: 1000,
      translateMaxCharsSarvam: 2000,
    },
  } as const;
}

export function isSarvamConfigured(): boolean {
  return Boolean(process.env.SARVAM_API_KEY?.trim());
}
