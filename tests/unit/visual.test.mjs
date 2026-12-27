import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { PDFDocument } from "pdf-lib";

const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const testModule = require("../../src/lib/visual/core.ts");
const {
  shouldAnalyzeVisualPage, explicitPageNumbers, fuseVisualResults,
  findAssociatedChunk, verifiedVisualIds, parseVisionResponse,
} = testModule;
const { slicePdfPage } = require("../../src/lib/visual/pdf-page.ts");

const element = {
  type: "DIAGRAM",
  boundingBox: { x: 100, y: 200, width: 500, height: 300 },
  description: "A series circuit with a battery, switch and resistor.",
  labels: ["battery", "switch", "resistor"],
};
const row = (id, pageNumber, similarity = 0.8) => ({
  id, documentId: "doc-owned", pageNumber, type: "DIAGRAM", description: element.description,
  boundingBox: element.boundingBox, associatedChunkId: null, similarity,
});

test("visual detection selects actual Sarvam layout tags", () => {
  assert.equal(shouldAnalyzeVisualPage({ hasImages: false, content: "", ocrMetadata: { layoutTags: ["table"] } }), true);
  assert.equal(shouldAnalyzeVisualPage({ hasImages: true, content: "", ocrMetadata: null }), true);
});

test("visual detection skips ordinary text pages and avoids unnecessary vision calls", () => {
  assert.equal(shouldAnalyzeVisualPage({ hasImages: false, content: "Introduction to thermodynamics", ocrMetadata: { layoutTags: ["paragraph"] } }), false);
});

test("visual detection catches captioned diagrams when layout tags miss them", () => {
  assert.equal(shouldAnalyzeVisualPage({ hasImages: false, content: "Figure 4.2: circuit", ocrMetadata: null }), true);
});

test("page references preserve original PDF page numbers including two-page comparisons", () => {
  assert.deepEqual(explicitPageNumbers("Compare tables on pages 15 and 30"), [15, 30]);
  assert.deepEqual(explicitPageNumbers("Explain the diagram on page 42"), [42]);
});

test("the six suggested end-to-end prompts preserve explicit page scope", () => {
  const prompts = [
    ["Explain the circuit diagram on page 2 and cite the battery and resistor values.", [2]],
    ["What is the temperature at 30 seconds according to the table on page 3?", [3]],
    ["Interpret the graph on page 4. When does the temperature become stable?", [4]],
    ["Use the equation on page 5 and the circuit values on page 2 to calculate current.", [5, 2]],
    ["Explain the flowchart on page 6 in the correct order.", [6]],
    ["Compare the table and graph: do they show consistent temperature values?", []],
  ];
  for (const [prompt, pages] of prompts) assert.deepEqual(explicitPageNumbers(prompt), pages);
});

test("PDF visual extraction isolates the requested original page and enforces size limit", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([111, 100]);
  pdf.addPage([222, 200]);
  pdf.addPage([333, 300]);
  const bytes = await slicePdfPage(pdf, 2);
  const extracted = await PDFDocument.load(bytes);
  assert.equal(extracted.getPageCount(), 1);
  assert.equal(extracted.getPage(0).getWidth(), 222);
  await assert.rejects(slicePdfPage(pdf, 4), RangeError);
  await assert.rejects(slicePdfPage(pdf, 2, 1), /size limit/);
});

test("mock vision response validates labels, values and bounded crop coordinates", () => {
  assert.deepEqual(parseVisionResponse(JSON.stringify({ elements: [element] })), [element]);
  assert.throws(() => parseVisionResponse(JSON.stringify({ elements: [{ ...element, boundingBox: { x: 900, y: 0, width: 200, height: 100 } }] })));
});

test("empty mocked vision response safely preserves text-only behavior", () => {
  assert.deepEqual(parseVisionResponse('{"elements":[]}'), []);
});

test("visual RRF merges duplicate vector and full-text hits once", () => {
  const results = fuseVisualResults([row("v1", 42), row("v2", 43)], [row("v1", 42)], 4);
  assert.deepEqual(results.map((item) => item.id), ["v1", "v2"]);
  assert.equal(results[0].pageNumber, 42);
  assert.ok(results[0].score > results[1].score);
});

test("visual RRF returns full-text results when embeddings are unavailable", () => {
  assert.deepEqual(fuseVisualResults([], [row("v1", 42)]).map((item) => item.id), ["v1"]);
  assert.equal(fuseVisualResults([], [row("v1", 42), row("v1", 42)])[0].score, fuseVisualResults([], [row("v1", 42)])[0].score);
});

test("visual to text association requires shared terms rather than blindly linking a page", () => {
  const chunks = [
    { id: "unrelated", content: "A paragraph about weather patterns" },
    { id: "related", content: "The battery connects to a switch and resistor" },
  ];
  assert.equal(findAssociatedChunk(element, chunks)?.id, "related");
  assert.equal(findAssociatedChunk({ description: "Something entirely different", labels: [] }, chunks), null);
});

test("visual citations only keep retrieved IDs and remove duplicates", () => {
  assert.deepEqual(verifiedVisualIds(["VISUAL:v1", "v1", "v-forged"], ["v1"]), ["v1"]);
});
