import type { LanguageOption } from "@/types";

export const APP_NAME = "SunoDocs";
export const APP_TAGLINE = "Read Smarter. Understand Deeper. Learn in Your Language.";
export const APP_DESCRIPTION =
  "Turn your PDFs and study materials into interactive learning experiences. Ask questions, understand concepts, and listen to explanations in Bengali, Hindi, and English.";

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    code: "en-IN",
    prismaCode: "EN_IN",
    label: "English",
    nativeLabel: "English",
    shortLabel: "EN",
    description: "Clear academic English with examples",
  },
  {
    code: "bn-IN",
    prismaCode: "BN_IN",
    label: "Bengali",
    nativeLabel: "বাংলা",
    shortLabel: "BN",
    description: "Natural Bengali preserving technical terms",
  },
  {
    code: "hi-IN",
    prismaCode: "HI_IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    shortLabel: "HI",
    description: "Natural Hindi preserving technical terms",
  },
] as const;

export const DEFAULT_LANGUAGE_CODE = "en-IN" as const;

export const DOCUMENT_STATUS_META = {
  UPLOADED: {
    label: "Uploaded",
    description: "Stored safely and waiting to queue",
    tone: "neutral" as const,
  },
  QUEUED: {
    label: "Queued",
    description: "Scheduled for Sarvam Document AI extraction",
    tone: "violet" as const,
  },
  PROCESSING: {
    label: "Processing",
    description: "Extracting pages and building search index",
    tone: "peach" as const,
  },
  COMPLETED: {
    label: "Ready",
    description: "Indexed and ready for AI chat and quizzes",
    tone: "success" as const,
  },
  FAILED: {
    label: "Failed",
    description: "Processing failed — retry or re-upload PDF",
    tone: "error" as const,
  },
} as const;

export const SUNODOCS_SYSTEM_PROMPT = `You are SunoDocs, an educational document assistant.

Answer questions using the provided document context.

Do not invent facts or source references.

If the document does not contain the answer, clearly say that the provided material does not contain sufficient information.

Explain concepts in the requested language.

Use beginner-friendly examples when helpful.

Preserve mathematical expressions, programming syntax, and technical terminology.

Be accurate, structured, and concise.`;

export const SUGGESTED_CHAT_PROMPTS = [
  "Explain this chapter",
  "Summarize this page",
  "Explain with a simple example",
  "Give me important points",
  "Explain in Bengali",
] as const;

export const SUMMARY_OPTIONS = [
  {
    id: "SHORT",
    label: "Short Summary",
    description: "Quick 30-second overview of core ideas",
  },
  {
    id: "DETAILED",
    label: "Detailed Summary",
    description: "Structured breakdown section by section",
  },
  {
    id: "BEGINNER",
    label: "Beginner Friendly",
    description: "Simple language with everyday analogies",
  },
  {
    id: "IMPORTANT_POINTS",
    label: "Important Points",
    description: "High-yield bullet takeaways to remember",
  },
  {
    id: "EXAM_NOTES",
    label: "Exam Prep Notes",
    description: "Definitions, formulas, and likely questions",
  },
] as const;

export const LIMITS = {
  MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_FILE_SIZE_MB ?? 20),
  DOC_AI_PAGES_PER_BATCH: Number(process.env.DOC_AI_PAGES_PER_BATCH ?? 20),
  TTS_MAX_CHARS: 2500,
  STT_MAX_SECONDS: 30,
  CHUNK_SIZE: Number(process.env.RAG_CHUNK_SIZE ?? 1000),
  CHUNK_OVERLAP: Number(process.env.RAG_CHUNK_OVERLAP ?? 150),
  TOP_K: Number(process.env.RAG_TOP_K ?? 6),
} as const;
