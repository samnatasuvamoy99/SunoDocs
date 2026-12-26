import { LIMITS } from "@/constants";
import { estimateTokens } from "@/lib/sarvam/document-ai";

export interface PageTextInput {
  id: string;
  pageNumber: number;
  content: string;
}

export interface GeneratedChunk {
  pageId: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  metadata: {
    charLength: number;
    heading?: string;
  };
}

function splitIntoSentences(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Prefer paragraph splits first, then sentence splits on long paragraphs
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const units: string[] = [];
  for (const para of paragraphs) {
    if (para.length <= 450) {
      units.push(para);
      continue;
    }
    const sentences = para
      .split(/(?<=[.?!।])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    units.push(...sentences);
  }
  return units;
}

function detectHeading(text: string): string | undefined {
  const firstLine = text.split("\n")[0]?.trim() ?? "";
  if (
    firstLine.length > 0 &&
    firstLine.length <= 90 &&
    !/[.?!]$/.test(firstLine)
  ) {
    return firstLine.replace(/^#+\s*/, "");
  }
  return undefined;
}

/**
 * Splits extracted PDF pages into overlapping, page-aware chunks.
 * Strictly preserves page boundaries so every citation maps to one exact pageNumber.
 */
export function chunkDocumentPages(
  pages: PageTextInput[],
  options?: { chunkSize?: number; chunkOverlap?: number }
): GeneratedChunk[] {
  const chunkSize = Math.max(200, options?.chunkSize ?? LIMITS.CHUNK_SIZE);
  const chunkOverlap = Math.max(
    0,
    Math.min(Math.floor(chunkSize / 2), options?.chunkOverlap ?? LIMITS.CHUNK_OVERLAP)
  );

  const chunks: GeneratedChunk[] = [];
  let chunkIndex = 0;

  const sortedPages = pages.slice().sort((a, b) => a.pageNumber - b.pageNumber);

  for (const page of sortedPages) {
    const raw = page.content.trim();
    if (!raw) continue;

    const units = splitIntoSentences(raw);
    if (units.length === 0) continue;

    let current = "";
    let heading = detectHeading(raw);

    const flush = (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      chunks.push({
        pageId: page.id,
        pageNumber: page.pageNumber,
        chunkIndex,
        content: cleaned,
        tokenCount: estimateTokens(cleaned),
        metadata: {
          charLength: cleaned.length,
          ...(heading ? { heading } : {}),
        },
      });
      chunkIndex++;
    };

    for (const unit of units) {
      // Handle rare single sentence longer than chunkSize
      if (unit.length > chunkSize) {
        if (current) {
          flush(current);
          current = "";
        }
        let cursor = 0;
        while (cursor < unit.length) {
          const end = Math.min(unit.length, cursor + chunkSize);
          flush(unit.slice(cursor, end));
          if (end >= unit.length) break;
          cursor = Math.max(cursor + 1, end - chunkOverlap);
        }
        continue;
      }

      const candidate = current ? `${current}\n\n${unit}` : unit;
      if (candidate.length <= chunkSize) {
        current = candidate;
      } else {
        flush(current);
        const maybeNewHeading = detectHeading(unit);
        if (maybeNewHeading) heading = maybeNewHeading;

        // Carry tail overlap from previous chunk cleanly
        if (chunkOverlap > 0 && current.length > chunkOverlap) {
          const tail = current.slice(-chunkOverlap).trimStart();
          current = tail ? `${tail}\n\n${unit}` : unit;
          if (current.length > chunkSize * 1.25) {
            current = unit;
          }
        } else {
          current = unit;
        }
      }
    }

    if (current.trim()) {
      flush(current);
    }
  }

  return chunks;
}
