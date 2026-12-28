import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { PDFDocument } from "pdf-lib";

const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const { callGeminiWithFallback } = require("../../src/lib/gemini/client.ts");
const { getVisionModelChain } = require("../../src/lib/gemini/vision-config.ts");
const { analyzeVisualPage } = require("../../src/lib/visual/vision.ts");
const { createStudyChatCompletion } = require("../../src/lib/gemini/study-chat.ts");

function configure(t, values = {}) {
  for (const [key, value] of Object.entries({ GEMINI_API_KEY: "unit-test-key", ...values })) {
    const previous = process.env[key];
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "info", () => {});
}

test("vision chain preserves order, removes duplicates and supports explicit single-model configuration", t => {
  configure(t, { GEMINI_VISION_MODEL: "'vision-a'", GEMINI_VISION_FALLBACK_MODELS: "vision-b, vision-a, vision-c, vision-b" });
  assert.deepEqual(getVisionModelChain(), ["vision-a", "vision-b", "vision-c"]);
  process.env.GEMINI_VISION_FALLBACK_MODELS = "";
  assert.deepEqual(getVisionModelChain(), ["vision-a"]);
});

test("vision defaults provide a second PDF model independently from research configuration", t => {
  configure(t, { GEMINI_VISION_MODEL: undefined, GEMINI_VISION_FALLBACK_MODELS: undefined, GEMINI_FALLBACK_MODELS: "research-only" });
  assert.deepEqual(getVisionModelChain(), ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-2.5-flash"]);
  process.env.GEMINI_VISION_MODEL = "gemini-2.5-flash";
  assert.deepEqual(getVisionModelChain(), ["gemini-2.5-flash", "gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]);
});

test("real visual analysis rotates after busy models and preserves PDF input, descriptions and selected model", async t => {
  configure(t, { GEMINI_VISION_MODEL: "vision-a", GEMINI_VISION_FALLBACK_MODELS: "vision-b,vision-c" });
  const calls = [];
  const element = { type: "TABLE", description: "Temperature at 30 seconds is 45 degrees Celsius.", labels: ["30 s", "45 C"], boundingBox: { x: 10, y: 10, width: 800, height: 800 }, evidence: {
    objects: ["table"], visibleLabels: ["30 s", "45 C"], relationships: [], uncertainties: [], textConflicts: [], circuit: null, graph: null, equation: null,
    table: { headers: ["Time (s)", "Temperature (C)"], rows: [["30", "45"]], units: ["s", "C"] },
  } };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    if (calls.length <= 2) return new Response("{}", { status: calls.length === 1 ? 429 : 503 });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ elements: [element] }) }] } }] });
  });
  const pdf = await PDFDocument.create(); pdf.addPage();
  const result = await analyzeVisualPage({ pdf, pageNumber: 1, surroundingText: "Table of temperatures" });
  assert.equal(result.model, "vision-c");
  assert.deepEqual(result.elements, [element]);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map(call => new URL(call.url).pathname.split("/").pop()), ["vision-a:generateContent", "vision-b:generateContent", "vision-c:generateContent"]);
  assert.deepEqual(calls[0].body, calls[2].body);
  assert.equal(calls[2].body.contents[0].parts[1].inline_data.mime_type, "application/pdf");
});

for (const status of [400, 401, 403]) {
  test(`fallback stops on HTTP ${status} instead of retrying other models`, async t => {
    configure(t);
    const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("{}", { status }));
    await assert.rejects(callGeminiWithFallback({ body: {}, models: ["a", "b"] }), error => error.code === (status === 400 ? "GEMINI_BAD_REQUEST" : "GEMINI_AUTH_FAILED"));
    assert.equal(fetchMock.mock.callCount(), 1);
  });
}

test("fallback rotates on network failures, timeouts and unavailable models", async t => {
  configure(t);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    calls++;
    if (calls === 1) throw new TypeError("network unavailable");
    if (calls === 2) return new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(new DOMException("timeout", "AbortError")), { once: true }));
    if (calls === 3) return new Response("{}", { status: 404 });
    return Response.json({ ok: true });
  });
  const result = await callGeminiWithFallback({ body: {}, models: ["a", "b", "c", "d"], timeoutMs: 10 });
  assert.equal(result.modelUsed, "d");
  assert.equal(result.fellBack, true);
  assert.deepEqual(result.attempts.map(attempt => attempt.status), ["NETWORK_ERROR", "TIMEOUT", 404]);
});

test("overall deadline bounds model retries", async t => {
  configure(t);
  const fetchMock = t.mock.method(globalThis, "fetch", async (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(new DOMException("timeout", "AbortError")), { once: true })));
  await assert.rejects(callGeminiWithFallback({ body: {}, models: ["a", "b", "c"], timeoutMs: 1000, totalTimeoutMs: 10 }), error => error.code === "GEMINI_ALL_MODELS_BUSY");
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("all busy models return a recoverable failure without a fabricated response", async t => {
  configure(t);
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("{}", { status: 503 }));
  await assert.rejects(callGeminiWithFallback({ body: {}, models: ["a", "b"] }), error => error.code === "GEMINI_ALL_MODELS_BUSY");
  assert.equal(fetchMock.mock.callCount(), 2);
});

test("study answer falls back from busy Sarvam through Gemini models with the same evidence and citation contract", async t => {
  configure(t, { SARVAM_API_KEY: "mock-sarvam-key", GEMINI_MODEL: "chat-a", GEMINI_FALLBACK_MODELS: "chat-b" });
  const calls = [];
  const content = JSON.stringify({ answer: "The current is V/R.", citedChunkIds: ["equation-page5"], citedVisualIds: ["circuit-page2"] });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    if (calls.length === 1) return new Response("{}", { status: 429 });
    if (calls.length === 2) return new Response("{}", { status: 503 });
    return Response.json({ candidates: [{ content: { parts: [{ text: content }] } }] });
  });
  const result = await createStudyChatCompletion({ messages: [
    { role: "system", content: "Return JSON with citedChunkIds and citedVisualIds; use only supplied evidence." },
    { role: "user", content: "[CHUNK:equation-page5 | Page 5] I=V/R\n[VISUAL:circuit-page2 | Page 2] Battery and resistor values." },
  ] });
  assert.equal(result.model, "chat-b");
  assert.equal(result.content, content);
  assert.match(calls[2].body.systemInstruction.parts[0].text, /citedVisualIds/);
  assert.match(calls[2].body.contents[0].parts[0].text, /VISUAL:circuit-page2/);
  assert.equal(calls.length, 3);
});

test("successful Sarvam answers do not call Gemini", async t => {
  configure(t, { SARVAM_API_KEY: "mock-sarvam-key" });
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({ model: "primary", choices: [{ message: { content: '{"answer":"grounded"}' } }] }));
  const result = await createStudyChatCompletion({ messages: [{ role: "user", content: "question" }] });
  assert.equal(result.model, "primary");
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("Sarvam authentication errors stop without provider fallback", async t => {
  configure(t, { SARVAM_API_KEY: "mock-sarvam-key" });
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response("{}", { status: 401 }));
  await assert.rejects(createStudyChatCompletion({ messages: [] }), error => error.code === "AUTH_FAILED");
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("Sarvam timeouts can fall back even though POST transport retries are disabled", async t => {
  configure(t, { SARVAM_API_KEY: "mock-sarvam-key", GEMINI_MODEL: "chat-a" });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++calls === 1) throw new DOMException("timed out", "AbortError");
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"answer":"grounded","citedChunkIds":[],"citedVisualIds":[]}' }] } }] });
  });
  assert.equal((await createStudyChatCompletion({ messages: [{ role: "user", content: "question" }] })).model, "chat-a");
  assert.equal(calls, 2);
});
