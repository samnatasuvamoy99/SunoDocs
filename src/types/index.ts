export type LanguageCode = "en-IN" | "bn-IN" | "hi-IN";
export type PrismaLanguageCode = "EN_IN" | "BN_IN" | "HI_IN";

export interface LanguageOption {
  code: LanguageCode;
  prismaCode: PrismaLanguageCode;
  label: string;
  nativeLabel: string;
  shortLabel: string;
  description: string;
}

export type DocumentStatus =
  | "UPLOADED"
  | "QUEUED"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED";

export type SummaryType =
  | "SHORT"
  | "DETAILED"
  | "BEGINNER"
  | "IMPORTANT_POINTS"
  | "EXAM_NOTES";

export type QuizDifficulty = "EASY" | "MEDIUM" | "HARD";
export type QuizQuestionType = "MCQ" | "TRUE_FALSE" | "CONCEPTUAL";
export type FlashcardStatus = "NEW" | "LEARNING" | "REVISION" | "KNOWN";

export interface SourceCitation {
  documentId: string;
  pageNumber: number;
  chunkId: string;
  excerpt: string;
  visualElementId?: string;
  visualType?: "IMAGE" | "DIAGRAM" | "TABLE" | "GRAPH" | "EQUATION" | "FLOWCHART";
  boundingBox?: { x: number; y: number; width: number; height: number };
  visualEvidence?: import("@/lib/visual/evidence").VisualEvidence;
}

export interface ChatAnswerPayload {
  answer: string;
  sources: SourceCitation[];
}

export interface DocumentChunkRecord {
  id: string;
  documentId: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  embedding: number[];
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
