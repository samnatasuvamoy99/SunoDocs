import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { PDFDocument } from "pdf-lib";
const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const { visualEvidenceSchema, deriveCircuitConstraint, constantGraphIntervals, tableValueAt, rearrangeVoltageEquation, readVisualEvidence } = require("../../src/lib/visual/evidence.ts");
const { answerVerifiedCircuitQuestion, finalizeVisualAnswer, buildVisualContext, groundedResponseSchema, validateGroundedReport, circuitTextConflicts } = require("../../src/lib/visual/grounding.ts");
const { analyzeVisualPage } = require("../../src/lib/visual/vision.ts");

const blank = () => ({ objects: [], visibleLabels: [], relationships: [], uncertainties: [], textConflicts: [], circuit: null, table: null, graph: null, equation: null });
const circuit = (state = "OPEN") => ({ topology: "SINGLE_SERIES_LOOP", switchStates: [state], path: state === "OPEN" ? "BROKEN" : "COMPLETE", voltageV: 12, resistanceOhm: 6, singleSourceAndResistor: true, indicatedDirection: "Orange arrow along the wire", polarityVisible: false });
const visual = (evidence, type = "DIAGRAM") => ({ id: "visual-page2", documentId: "owned-doc", pageNumber: 2, type, description: "A circuit with a battery and resistor.", boundingBox: { x: 10, y: 10, width: 800, height: 800 }, associatedChunkId: null, score: 1, evidence: visualEvidenceSchema.parse(evidence) });
const rawAnswer = answer => JSON.stringify({ answer, citedChunkIds: [], citedVisualIds: ["visual-page2"] });

test("TEST 1: open 12 V / 6 Ω circuit overrides an incorrect 2 A model answer", () => {
  const item = visual({ ...blank(), circuit: circuit() });
  const report = finalizeVisualAnswer(rawAnswer("The current is 2 A."), [], [item], "en-IN", "Explain the circuit diagram.");
  assert.match(report.answer, /incomplete/);
  assert.match(report.answer, /No steady current/);
  assert.doesNotMatch(report.answer, /current is 2 A/);
  assert.equal(report.circuitConclusions[0].currentAmps, 0);
  assert.deepEqual(report.citedVisualIds, [item.id]);
});

test("TEST 2: confirmed closed complete ideal circuit calculates 12 / 6 = 2 A", () => {
  const item = visual({ ...blank(), circuit: circuit("CLOSED") });
  const report = finalizeVisualAnswer(rawAnswer("An answer."), [], [item], "en-IN", "Calculate the circuit current.");
  assert.equal(report.circuitConclusions[0].currentAmps, 2);
  assert.match(report.answer, /12 V \/ 6 Ω = 2 A/);
  assert.match(report.answer, /ideal components/);
});

test("verified simple-circuit answers need no LLM restatement; uncertain or mixed evidence still uses generation", () => {
  const open = visual({ ...blank(), circuit: circuit() });
  const direct = answerVerifiedCircuitQuestion([], [open], "en-IN", "Explain the circuit diagram");
  assert.equal(direct.circuitConclusions[0].currentAmps, 0);
  assert.equal(answerVerifiedCircuitQuestion([], [{ ...open, evidence: { ...open.evidence, circuit: { ...circuit(), topology: "PARALLEL" } } }], "en-IN", "Explain this circuit"), null);
  assert.equal(answerVerifiedCircuitQuestion([], [open, { ...open, evidence: null }], "en-IN", "Compare these diagrams"), null);
});

test("TEST 3: written closed-switch assumption and open image remain distinct and cited", () => {
  const item = visual({ ...blank(), circuit: circuit() });
  const chunks = [{ id: "text-2", documentId: item.documentId, pageNumber: 2, content: "Assume the switch is closed." }];
  const report = finalizeVisualAnswer(rawAnswer("Current flows."), chunks, [item], "en-IN", "Explain this circuit.");
  assert.match(report.answer, /open switch/);
  assert.match(report.answer, /closed switch/);
  assert.match(report.answer, /different states/);
  assert.ok(report.contradictions.length);
  assert.deepEqual(report.citedChunkIds, ["text-2"]);
});

test("TEST 4: orange direction arrow is never evidence of actual flow through an open circuit", () => {
  const item = visual({ ...blank(), circuit: circuit(), objects: ["orange arrow", "open switch"] });
  const report = finalizeVisualAnswer(rawAnswer("The orange arrow proves actual current flow."), [], [item], "en-IN", "What does the orange arrow mean?");
  assert.match(report.answer, /arrow indicates a direction only/);
  assert.match(report.answer, /not evidence of actual flow/);
  assert.equal(report.circuitConclusions[0].currentFlow, "NONE");
});

test("negative switch statements are not reported as closed-switch contradictions", () => {
  const item = visual({ ...blank(), circuit: circuit() });
  for (const content of ["The switch is not closed.", "সুইচ বন্ধ নয়।", "स्विच बंद नहीं है।"]) {
    assert.deepEqual(circuitTextConflicts(item, [{ id: "c", documentId: item.documentId, pageNumber: 2, content }]), []);
  }
});

test("TEST 5: temperature plateau is bounded to connected plotted data, with uncertainty preserved", () => {
  const graph = { xAxis: "Time", yAxis: "Temperature", xUnit: "s", yUnit: "°C", connectedPoints: true, straightSegments: true, points: [
    { x: 0, y: 20, precision: "EXACT" }, { x: 30, y: 50, precision: "EXACT" },
    { x: 60, y: 80, precision: "EXACT" }, { x: 90, y: 80, precision: "APPROXIMATE" }, { x: 120, y: 80, precision: "EXACT" },
  ], trends: ["Increasing, then constant"] };
  assert.deepEqual(constantGraphIntervals(graph), [{ start: 60, end: 120, value: 80, approximate: true }]);
  assert.deepEqual(constantGraphIntervals({ ...graph, connectedPoints: false }), []);
  assert.deepEqual(constantGraphIntervals({ ...graph, straightSegments: false }), []);
  const context = buildVisualContext(visual({ ...blank(), graph }, "GRAPH"));
  assert.match(context, /"start":60,"end":120/);
  assert.match(context, /APPROXIMATE/);
});

test("TEST 6: temperature lookup preserves exact rows, headers, missing cells and duplicates", () => {
  const table = { headers: ["Time (s)", "Temperature (°C)"], units: ["s", "°C"], rows: [["0", "20"], ["30", "50"], ["60", "80"], ["90", null]] };
  assert.deepEqual(tableValueAt(table, "Time (s)", "30", "Temperature (°C)"), { value: "50", rowIndex: 1, columnIndex: 1 });
  assert.equal(tableValueAt(table, "Time (s)", "90", "Temperature (°C)").value, null);
  assert.equal(tableValueAt({ ...table, rows: [...table.rows, ["30", "55"]] }, "Time (s)", "30", "Temperature (°C)"), null);
  assert.equal(visualEvidenceSchema.safeParse({ ...blank(), table: { ...table, rows: [["30"]] } }).success, false);
});

test("TEST 7: V = I × R rearranges with the nonzero-resistance condition and preserves ambiguous signs", () => {
  const equation = { expression: "V = I × R", variables: [{ symbol: "V", unit: "V" }, { symbol: "I", unit: "A" }, { symbol: "R", unit: "Ω" }], ambiguous: false };
  assert.equal(rearrangeVoltageEquation(equation), "I = V / R (R ≠ 0)");
  assert.equal(rearrangeVoltageEquation({ ...equation, expression: "V = I - R" }), null);
  assert.equal(rearrangeVoltageEquation({ ...equation, ambiguous: true }), null);
  const item = visual({ ...blank(), equation: { ...equation, ambiguous: true } }, "EQUATION");
  assert.match(finalizeVisualAnswer(rawAnswer("The result is 2 A."), [], [item], "en-IN", "Use this equation to calculate current").answer, /cannot be justified/);
});

test("TEST 8: missing or legacy visual evidence produces an honest limitation", () => {
  const missing = finalizeVisualAnswer(rawAnswer("There is a circuit on page 999."), [], [], "en-IN", "Explain the missing diagram.");
  assert.match(missing.answer, /not enough verified visual evidence/);
  assert.deepEqual(missing.citedVisualIds, []);
  const legacy = { ...visual({ ...blank(), circuit: circuit() }), evidence: null };
  const result = finalizeVisualAnswer(rawAnswer("The current is 2 A."), [], [legacy], "en-IN", "Explain the circuit.");
  assert.match(result.answer, /Reanalyze/);
});

test("closed contacts alone and an open parallel branch do not establish total circuit current", () => {
  assert.equal(deriveCircuitConstraint({ ...circuit("CLOSED"), path: "UNKNOWN" }).currentFlow, "UNKNOWN");
  assert.equal(deriveCircuitConstraint({ ...circuit(), topology: "PARALLEL" }).currentFlow, "UNKNOWN");
  assert.equal(deriveCircuitConstraint({ ...circuit("CLOSED"), singleSourceAndResistor: false }).currentAmps, null);
});

test("structured observation and contradiction references reject forged or ungrounded IDs", () => {
  const item = visual({ ...blank(), circuit: circuit() });
  const report = groundedResponseSchema.parse({ answer: "An answer", visualObservations: [{ statement: "Unsupported", citedVisualIds: ["forged"] }], textualEvidence: [{ statement: "Unsupported", citedChunkIds: [] }], contradictions: [{ statement: "Unsupported", citedVisualIds: [item.id] }] });
  const validated = validateGroundedReport(report, [], [item]);
  assert.deepEqual(validated.visualObservations, []);
  assert.deepEqual(validated.textualEvidence, []);
  assert.deepEqual(validated.contradictions, []);
});

test("canonical circuit conclusions remain in Bengali and Hindi", () => {
  const item = visual({ ...blank(), circuit: circuit() });
  const bn = finalizeVisualAnswer(rawAnswer("incorrect"), [], [item], "bn-IN", "সার্কিট ব্যাখ্যা করুন");
  const hi = finalizeVisualAnswer(rawAnswer("incorrect"), [], [item], "hi-IN", "परिपथ समझाएं");
  assert.match(bn.answer, /অসম্পূর্ণ/); assert.match(bn.answer, /0 A/);
  assert.match(hi.answer, /अधूरा/); assert.match(hi.answer, /0 A/);
});

test("mocked vision preserves structured evidence, versionable metadata and conservative extraction instructions", async t => {
  const previous = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "mock-key";
  t.after(() => { if (previous === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous; });
  const evidence = visualEvidenceSchema.parse({ ...blank(), circuit: circuit(), objects: ["open switch", "battery", "resistor"] });
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.match(body.contents[0].parts[0].text, /arrow only indicates direction/);
    assert.ok(body.generationConfig.responseSchema.properties.elements.items.required.includes("evidence"));
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ elements: [{ type: "DIAGRAM", boundingBox: { x: 10, y: 10, width: 900, height: 900 }, description: "An open circuit with a 12 V battery and 6 Ω resistor.", labels: ["12 V", "6 Ω"], evidence }] }) }] } }] });
  });
  const pdf = await PDFDocument.create(); pdf.addPage();
  const result = await analyzeVisualPage({ pdf, pageNumber: 1, surroundingText: "Assume the switch is closed." });
  assert.equal(result.elements[0].evidence.circuit.switchStates[0], "OPEN");
  assert.deepEqual(readVisualEvidence({ evidence: result.elements[0].evidence }), evidence);
  assert.equal(readVisualEvidence({ source: "old-version" }), null);
});

test("plain text-only RAG answers keep working without visual evidence", () => {
  assert.equal(finalizeVisualAnswer("A grounded text explanation.", [{ id: "c1", documentId: "d", pageNumber: 1, content: "Text" }], [], "en-IN", "Explain this chapter").answer, "A grounded text explanation.");
});
