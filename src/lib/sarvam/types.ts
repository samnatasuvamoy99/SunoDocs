import type { LanguageCode } from "@/types";

export interface SarvamChatMessage {
  role: "system" | "developer" | "user" | "assistant";
  content: string;
}

export type SarvamReasoningEffort = "none" | "low" | "medium" | "high" | "max";

export interface SarvamChatRequest {
  messages: SarvamChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  sessionAffinity?: string;
  reasoningEffort?: SarvamReasoningEffort;
  responseFormat?: { type: "json_object" | "text" };
}

export interface SarvamChatResponse {
  id: string;
  model: string;
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface SarvamEmbeddingResponse {
  model: string;
  embeddings: number[][];
  dimensions: number;
}

export type DocAiJobStatus =
  | "pending"
  | "accepted"
  | "running"
  | "completed"
  | "partially_completed"
  | "failed"
  | "rejected";

export interface DocAiSubmitResult {
  jobId: string;
  status: DocAiJobStatus;
}

export interface DocAiStatusResult {
  jobId: string;
  status: DocAiJobStatus;
  errorMessage?: string;
}

export type SarvamAudioCodec = "mp3" | "wav" | "aac" | "opus" | "flac";

export interface SarvamTtsRequest {
  text: string;
  languageCode: LanguageCode;
  speaker?: string;
  model?: string;
  outputAudioCodec?: SarvamAudioCodec;
  speechSampleRate?: 8000 | 16000 | 22050 | 24000 | 48000;
}

export interface SarvamTtsResult {
  audioBase64: string;
  mimeType: string;
  format: string;
  model: string;
  speaker: string;
}

export type SarvamSttMode =
  | "transcribe"
  | "translate"
  | "verbatim"
  | "translit"
  | "codemix";

export interface SarvamSttRequest {
  audioBuffer: Buffer;
  filename: string;
  mimeType: string;
  languageCode?: LanguageCode | "unknown";
  mode?: SarvamSttMode;
  model?: string;
}

export interface SarvamSttResult {
  transcript: string;
  languageCode?: string;
}

export interface SarvamTranslateRequest {
  input: string;
  sourceLanguageCode: LanguageCode | "auto";
  targetLanguageCode: LanguageCode;
  model?: string;
}

export interface SarvamTranslateResult {
  translatedText: string;
  sourceLanguageCode: string;
  requestId?: string;
}
