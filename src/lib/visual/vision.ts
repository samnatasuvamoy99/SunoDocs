import { PDFDocument } from "pdf-lib";
import { callGeminiWithFallback } from "@/lib/gemini/client";
import { getVisionModelChain } from "@/lib/gemini/vision-config";
import { VISUAL_EXTRACTION_INSTRUCTIONS } from "./evidence";
import { visualProviderSchema } from "./provider-schema";
import { slicePdfPage } from "./pdf-page";
import { shouldAnalyzeVisualPage, parseVisionResponse, visualElementSchema, type DetectedVisual } from "./core";
export { shouldAnalyzeVisualPage };
export { visualElementSchema };
export type { DetectedVisual };


export async function analyzeVisualPage(params: {
  pdf: PDFDocument;
  pageNumber: number;
  surroundingText: string;
}): Promise<{ elements: DetectedVisual[]; model: string }> {
  const bytes = await slicePdfPage(params.pdf, params.pageNumber);

  const result = await callGeminiWithFallback<{
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  }>({
    models: getVisionModelChain(),
    timeoutMs: 25_000,
    totalTimeoutMs: 60_000,
    body: {
      contents: [{ role: "user", parts: [
        { text: `${VISUAL_EXTRACTION_INSTRUCTIONS}\nInspect this single PDF page for images, diagrams, tables, graphs, equations and flowcharts. Bounding boxes use top-left origin 0..1000 page coordinates.\nNearby OCR text (a separate source; may conflict with the image):\n${params.surroundingText.slice(0, 3500)}` },
        { inline_data: { mime_type: "application/pdf", data: Buffer.from(bytes).toString("base64") } },
      ] }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 8192, responseSchema: visualProviderSchema },
    },
  });
  const raw = result.data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  const elements = parseVisionResponse(raw);
  if (elements.some(element => !element.evidence)) throw new Error("Vision response omitted structured visual evidence.");
  return { elements, model: result.modelUsed };
}
