import { z } from "zod";
import { visualEvidenceSchema, readVisualEvidence, type VisualEvidence } from "./evidence";

export interface VisualBox { x: number; y: number; width: number; height: number }
export type VisualType = "IMAGE" | "DIAGRAM" | "TABLE" | "GRAPH" | "EQUATION" | "FLOWCHART";
export interface VisualCandidate {
  id: string;
  documentId: string;
  pageNumber: number;
  type: VisualType;
  description: string;
  boundingBox: VisualBox;
  associatedChunkId: string | null;
  score: number;
  evidence?: VisualEvidence | null;
}
export interface VisualRow extends Omit<VisualCandidate, "score"> { similarity?: number; rank?: number; processingMetadata?: unknown }

export function shouldAnalyzeVisualPage(page: { hasImages: boolean; content: string; ocrMetadata: unknown }): boolean {
  const meta = page.ocrMetadata as { layoutTags?: unknown } | null;
  const tags = Array.isArray(meta?.layoutTags) ? meta.layoutTags.join(" ") : "";
  return page.hasImages || /\b(image|figure|diagram|table|graph|chart|equation|formula|flowchart)\b/i.test(tags)
    || /\b(fig(?:ure)?\.?\s*\d+|table\s*\d+|graph\s*\d+|diagram\s*\d+)\b/i.test(page.content);
}

export function explicitPageNumbers(query: string): number[] {
  const pages = new Set<number>();
  for (const match of query.matchAll(/\bpages?\s+(\d{1,4})(?:\s*(?:,|and|&)\s*(\d{1,4}))?/gi)) {
    for (const value of [match[1], match[2]]) if (value && Number(value) > 0) pages.add(Number(value));
  }
  return [...pages];
}

export function fuseVisualResults(vector: VisualRow[], fullText: VisualRow[], topK = 4): VisualCandidate[] {
  const ranked = new Map<string, VisualCandidate>();
  for (const [list, isVector] of [[vector, true], [fullText, false]] as const) {
    const seenList = new Set<string>();
    list.forEach((row, index) => {
      if (seenList.has(row.id)) return;
      seenList.add(row.id);
      const contribution = 1 / (60 + index + 1) + (isVector ? (row.similarity ?? 0) * 0.01 : 0);
      const existing = ranked.get(row.id);
      if (existing) existing.score += contribution;
      else ranked.set(row.id, { ...row, evidence: row.evidence ?? readVisualEvidence(row.processingMetadata), score: contribution });
    });
  }
  return [...ranked.values()].sort((a, b) => b.score - a.score).slice(0, topK);
}

function textTerms(value: string): Set<string> {
  return new Set((value.toLowerCase().match(/[a-z]{4,}|[\u0900-\u097f]{3,}|[\u0980-\u09ff]{3,}/g) ?? []).filter((word) => !["figure", "image", "diagram", "page", "table"].includes(word)));
}

export function findAssociatedChunk<T extends { id: string; content: string }>(element: { description: string; labels: string[] }, chunks: T[]): T | null {
  const terms = textTerms(`${element.description} ${element.labels.join(" ")}`);
  let best: T | null = null;
  let bestOverlap = 0;
  for (const chunk of chunks) {
    const haystack = textTerms(chunk.content);
    const overlap = [...terms].filter((term) => haystack.has(term)).length;
    if (overlap > bestOverlap) { best = chunk; bestOverlap = overlap; }
  }
  return bestOverlap >= 2 ? best : null;
}

export function verifiedVisualIds(citedIds: string[], retrievedIds: string[]): string[] {
  const allowed = new Set(retrievedIds);
  return [...new Set(citedIds.map((id) => id.replace(/^VISUAL:/i, "").trim()))].filter((id) => allowed.has(id));
}
const boxSchema = z.object({
  x: z.number().min(0).max(1000), y: z.number().min(0).max(1000),
  width: z.number().positive().max(1000), height: z.number().positive().max(1000),
}).refine((box) => box.x + box.width <= 1000 && box.y + box.height <= 1000);

export const visualElementSchema = z.object({
  type: z.enum(["IMAGE", "DIAGRAM", "TABLE", "GRAPH", "EQUATION", "FLOWCHART"]),
  boundingBox: boxSchema,
  description: z.string().trim().min(15).max(4000),
  labels: z.array(z.string().trim().min(1).max(150)).max(30).default([]),
  // Older cached/provider records remain readable; new vision requests require this field.
  evidence: visualEvidenceSchema.optional(),
});
export type DetectedVisual = z.infer<typeof visualElementSchema>;

const visionResponseSchema = z.object({ elements: z.array(visualElementSchema).max(12) });
export function parseVisionResponse(raw: string): DetectedVisual[] {
  return visionResponseSchema.parse(JSON.parse(raw)).elements;
}

