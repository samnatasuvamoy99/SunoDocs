import { getSarvamConfig } from "./config";
import { sarvamFetch } from "./client";
import { SarvamError } from "./errors";
import type {
  DocAiJobStatus,
  DocAiStatusResult,
  DocAiSubmitResult,
} from "./types";
import type { LanguageCode } from "@/types";

interface RawDocAiSubmitResponse {
  job_id?: string;
  status?: string;
}

interface RawDocAiStatusResponse {
  job_id?: string;
  status?: string;
  error?: string;
  message?: string;
}

interface RawDocAiDownloadUrlResponse {
  url?: string;
  download_url?: string;
}

export interface DocAiLayoutBlock {
  layout_tag?: string;
  reading_order?: number;
  text?: string;
  bounding_boxes?: unknown;
}

export interface DocAiPageResult {
  page_num?: number;
  blocks?: DocAiLayoutBlock[];
}

export interface DocAiParseResults {
  job_id?: string;
  type?: string;
  status?: string;
  usage?: {
    pages_total?: number;
    pages_processed?: number;
    pages_succeeded?: number;
    pages_failed?: number;
  };
  documents?: Array<{
    document_name?: string;
    pages?: DocAiPageResult[];
  }>;
}

export interface NormalizedExtractedPage {
  pageNumber: number;
  content: string;
  markdown: string;
  tokenCount: number;
  hasImages: boolean;
  ocrMetadata: {
    blockCount: number;
    layoutTags: string[];
  };
}

const VALID_STATUSES: ReadonlySet<string> = new Set([
  "pending",
  "accepted",
  "running",
  "completed",
  "partially_completed",
  "failed",
  "rejected",
]);

function normalizeStatus(raw?: string): DocAiJobStatus {
  const lower = (raw ?? "pending").toLowerCase();
  if (VALID_STATUSES.has(lower)) return lower as DocAiJobStatus;
  return "pending";
}

function stripSimpleHtml(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(tr|p|div|li|h[1-6])>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

/**
 * Converts Sarvam Document AI `/results` JSON into normalized page records,
 * preserving logical reading order and shifting page numbers for multi-batch PDFs.
 */
export function extractPagesFromDocAiResults(
  results: DocAiParseResults,
  pageOffset = 0
): NormalizedExtractedPage[] {
  const pages: NormalizedExtractedPage[] = [];
  const docEntries = results.documents ?? [];

  for (const doc of docEntries) {
    for (const rawPage of doc.pages ?? []) {
      const localPageNum = Number(rawPage.page_num ?? 0);
      if (!Number.isFinite(localPageNum) || localPageNum < 1) continue;

      const sortedBlocks = (rawPage.blocks ?? [])
        .slice()
        .sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0));

      const plainParts: string[] = [];
      const mdParts: string[] = [];
      const tags = new Set<string>();
      let hasImages = false;

      for (const block of sortedBlocks) {
        const tag = (block.layout_tag ?? "paragraph").toLowerCase();
        tags.add(tag);
        if (tag.includes("image") || tag.includes("figure") || tag.includes("signature")) {
          hasImages = true;
        }
        const rawText = (block.text ?? "").trim();
        if (!rawText) continue;

        if (tag === "table") {
          plainParts.push(stripSimpleHtml(rawText));
          mdParts.push(rawText);
        } else if (tag === "section-title" || tag === "title" || tag === "header") {
          plainParts.push(rawText);
          mdParts.push(`## ${rawText}`);
        } else {
          plainParts.push(rawText);
          mdParts.push(rawText);
        }
      }

      const content = plainParts.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
      const markdown = mdParts.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();

      pages.push({
        pageNumber: pageOffset + localPageNum,
        content,
        markdown,
        tokenCount: estimateTokens(content),
        hasImages,
        ocrMetadata: {
          blockCount: sortedBlocks.length,
          layoutTags: Array.from(tags),
        },
      });
    }
  }

  return pages.sort((a, b) => a.pageNumber - b.pageNumber);
}

/**
 * Submits a PDF batch (max 20 pages per Sarvam Document AI Parse API limit).
 * Endpoint: `POST /doc-ai/v1/job/parse`
 */
export async function submitDocAiParseJob(params: {
  fileBytes: Uint8Array;
  filename: string;
  language?: LanguageCode;
}): Promise<DocAiSubmitResult> {
  const config = getSarvamConfig();
  const form = new FormData();
  const arrayBuffer = params.fileBytes.buffer.slice(
    params.fileBytes.byteOffset,
    params.fileBytes.byteOffset + params.fileBytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], { type: "application/pdf" });
  form.append("file", blob, params.filename);
  form.append("language", params.language ?? "en-IN");

  const raw = await sarvamFetch<RawDocAiSubmitResponse>(
    config.endpoints.docAiParse,
    {
      method: "POST",
      body: form,
      timeoutMs: config.timeoutsMs.docAi,
      retries: 0, // Non-idempotent job creation
    }
  );

  if (!raw.job_id) {
    throw new SarvamError(
      "INVALID_RESPONSE",
      "Sarvam Document AI did not return a job_id."
    );
  }

  return {
    jobId: raw.job_id,
    status: normalizeStatus(raw.status),
  };
}

/**
 * Polls Document AI job status (`GET /doc-ai/v1/job/{job_id}/status`).
 */
export async function getDocAiJobStatus(
  jobId: string
): Promise<DocAiStatusResult> {
  const config = getSarvamConfig();
  const raw = await sarvamFetch<RawDocAiStatusResponse>(
    config.endpoints.docAiStatus(jobId),
    {
      method: "GET",
      timeoutMs: config.timeoutsMs.docAi,
      retries: 2,
    }
  );

  return {
    jobId: raw.job_id ?? jobId,
    status: normalizeStatus(raw.status),
    errorMessage: raw.error ?? raw.message,
  };
}

/**
 * Retrieves parsed JSON results (`GET /doc-ai/v1/job/{job_id}/results`).
 */
export async function getDocAiJobResults<T = DocAiParseResults>(
  jobId: string
): Promise<T> {
  const config = getSarvamConfig();
  return sarvamFetch<T>(config.endpoints.docAiResults(jobId), {
    method: "GET",
    timeoutMs: config.timeoutsMs.docAi,
    retries: 2,
  });
}

/**
 * Retrieves pre-signed ZIP download URL (`GET /doc-ai/v1/job/{job_id}/download-url`).
 */
export async function getDocAiDownloadUrl(jobId: string): Promise<string> {
  const config = getSarvamConfig();
  const raw = await sarvamFetch<RawDocAiDownloadUrlResponse>(
    config.endpoints.docAiDownloadUrl(jobId),
    {
      method: "GET",
      timeoutMs: config.timeoutsMs.docAi,
      retries: 2,
    }
  );
  const url = raw.url ?? raw.download_url;
  if (!url) {
    throw new SarvamError(
      "INVALID_RESPONSE",
      "Sarvam Document AI did not return a download URL."
    );
  }
  return url;
}
