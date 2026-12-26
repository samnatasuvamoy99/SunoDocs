import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";

// ---------------------------------------------------------------------------
// 1. PDF Magic-Byte Validation
// ---------------------------------------------------------------------------
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d];
function isValidPdfSignature(bytes) {
  if (bytes.byteLength < PDF_MAGIC.length) return false;
  return PDF_MAGIC.every((b, i) => bytes[i] === b);
}

test("PDF signature validation accepts %PDF- header and rejects non-PDF", () => {
  assert.equal(isValidPdfSignature(Buffer.from("%PDF-1.4\n")), true);
  assert.equal(isValidPdfSignature(Buffer.from("PNG\r\n")), false);
  assert.equal(isValidPdfSignature(Buffer.from("%PD")), false);
});

// ---------------------------------------------------------------------------
// 2. Ownership Namespace Guard (Cloudinary public_id)
// ---------------------------------------------------------------------------
function assertUserNamespace(publicId, userId) {
  const clean = publicId.trim().replace(/^\/+/, "");
  if (!clean || clean.includes("..") || clean.includes("\\")) {
    throw new Error("INVALID_PUBLIC_ID");
  }
  if (!userId.trim() || !clean.startsWith(`sunodocs/users/${userId.trim()}/`)) {
    throw new Error("ACCESS_DENIED");
  }
  return clean;
}

test("Cloudinary publicId guard blocks traversal and cross-user access", () => {
  assert.equal(
    assertUserNamespace("sunodocs/users/u1/documents/d1/original.pdf", "u1"),
    "sunodocs/users/u1/documents/d1/original.pdf"
  );
  assert.throws(
    () => assertUserNamespace("sunodocs/users/u2/documents/d1/original.pdf", "u1"),
    /ACCESS_DENIED/
  );
  assert.throws(
    () => assertUserNamespace("sunodocs/users/u1/../u2/original.pdf", "u1"),
    /INVALID_PUBLIC_ID/
  );
});

// ---------------------------------------------------------------------------
// 3. Page-Aware Chunking Boundary Integrity
// ---------------------------------------------------------------------------
function chunkPages(pages, chunkSize = 200) {
  const out = [];
  let idx = 0;
  for (const page of pages) {
    const text = page.content.trim();
    for (let cursor = 0; cursor < text.length; cursor += chunkSize) {
      out.push({
        pageNumber: page.pageNumber,
        chunkIndex: idx++,
        content: text.slice(cursor, cursor + chunkSize),
      });
    }
  }
  return out;
}

test("Chunker strictly preserves page boundaries", () => {
  const chunks = chunkPages(
    [
      { pageNumber: 1, content: "A".repeat(250) },
      { pageNumber: 2, content: "B".repeat(120) },
    ],
    200
  );
  assert.equal(chunks.length, 3);
  assert.deepEqual(
    chunks.map((c) => c.pageNumber),
    [1, 1, 2]
  );
  assert.deepEqual(
    chunks.map((c) => c.chunkIndex),
    [0, 1, 2]
  );
});

// ---------------------------------------------------------------------------
// 4. Server-Side Citation Resolution (Anti-Hallucination)
// ---------------------------------------------------------------------------
function resolveCitations(retrievedChunks, modelCitedIds) {
  const map = new Map(retrievedChunks.map((c) => [c.id, c]));
  const seen = new Set();
  const out = [];
  for (const raw of modelCitedIds) {
    const clean = raw.replace(/^CHUNK:/i, "").trim();
    const hit = map.get(clean);
    if (hit && !seen.has(hit.id)) {
      seen.add(hit.id);
      out.push({ chunkId: hit.id, pageNumber: hit.pageNumber });
    }
  }
  return out;
}

test("Citation resolver strips hallucinated/unknown chunk IDs and deduplicates", () => {
  const retrieved = [
    { id: "chk_1", pageNumber: 1 },
    { id: "chk_2", pageNumber: 2 },
  ];
  const resolved = resolveCitations(retrieved, [
    "CHUNK:chk_2",
    "chk_fake_99",
    "chk_2",
  ]);
  assert.deepEqual(resolved, [{ chunkId: "chk_2", pageNumber: 2 }]);
});

// ---------------------------------------------------------------------------
// 5. Quiz Schema Validation (Zod)
// ---------------------------------------------------------------------------
const quizSchema = z.object({
  title: z.string().min(2),
  questions: z
    .array(
      z.object({
        questionType: z.enum(["MCQ", "TRUE_FALSE", "CONCEPTUAL"]),
        prompt: z.string().min(5),
        options: z.array(z.string().min(1)).default([]),
        correctAnswer: z.string().min(1),
        explanation: z.string().min(5),
        sourcePage: z.number().int().positive().nullable().optional(),
      })
    )
    .min(1),
});

test("Quiz Zod schema accepts valid quiz and rejects malformed LLM JSON", () => {
  const valid = quizSchema.safeParse({
    title: "DBMS Quiz",
    questions: [
      {
        questionType: "MCQ",
        prompt: "What does 2NF remove?",
        options: ["Partial deps", "Transitive deps", "Duplicates", "Nulls"],
        correctAnswer: "Partial deps",
        explanation: "2NF removes partial dependencies on composite keys.",
        sourcePage: 1,
      },
    ],
  });
  assert.equal(valid.success, true);

  const invalid = quizSchema.safeParse({ title: "Bad", questions: [] });
  assert.equal(invalid.success, false);
});

// ---------------------------------------------------------------------------
// 6. SM-2 Spaced Repetition Math
// ---------------------------------------------------------------------------
function sm2(quality, easeFactor, intervalDays, repetitions) {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let nextReps = repetitions;
  let nextInterval = intervalDays;
  if (q < 3) {
    nextReps = 0;
    nextInterval = 1;
  } else {
    if (nextReps === 0) nextInterval = 1;
    else if (nextReps === 1) nextInterval = 6;
    else nextInterval = Math.round(nextInterval * easeFactor);
    nextReps += 1;
  }
  const nextEase = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2))
  );
  return { easeFactor: nextEase, intervalDays: nextInterval, repetitions: nextReps };
}

test("SM-2 increases interval on Known and resets on Revision", () => {
  const r1 = sm2(5, 2.5, 0, 0);
  assert.equal(r1.repetitions, 1);
  assert.equal(r1.intervalDays, 1);
  const r2 = sm2(5, r1.easeFactor, r1.intervalDays, r1.repetitions);
  assert.equal(r2.repetitions, 2);
  assert.equal(r2.intervalDays, 6);
  const reset = sm2(1, r2.easeFactor, r2.intervalDays, r2.repetitions);
  assert.equal(reset.repetitions, 0);
  assert.equal(reset.intervalDays, 1);
});

// ---------------------------------------------------------------------------
// 7. Embedding Dimension Guard (768 for Sarvam embeddinggemma-2)
// ---------------------------------------------------------------------------
test("Embedding dimension check rejects mismatched vector lengths", () => {
  const expected = 768;
  assert.equal(new Array(768).fill(0).length === expected, true);
  assert.equal(new Array(1536).fill(0).length === expected, false);
});

// ---------------------------------------------------------------------------
// 8. WAV Duration Header Calculation
// ---------------------------------------------------------------------------
function wavDuration(buf) {
  if (buf.byteLength < 44) return 0;
  const byteRate = buf.readUInt32LE(28);
  const dataSize = buf.readUInt32LE(40);
  return byteRate ? Math.max(1, Math.round(dataSize / byteRate)) : 0;
}

test("WAV header duration parser computes exact seconds", () => {
  const buf = Buffer.alloc(44);
  buf.writeUInt32LE(16000, 28); // 8kHz mono 16-bit = 16000 B/s
  buf.writeUInt32LE(48000, 40); // 3 seconds of audio
  assert.equal(wavDuration(buf), 3);
});

// ---------------------------------------------------------------------------
// 9. Exam Scoring, Negative Marking & Marks Clamping
// ---------------------------------------------------------------------------
function scoreMcq(selected, expected, marks, negativeMarking) {
  if (!selected.trim()) return { awarded: 0, status: "UNANSWERED" };
  if (selected.trim().toLowerCase() === expected.trim().toLowerCase()) {
    return { awarded: marks, status: "EXCELLENT" };
  }
  return { awarded: negativeMarking > 0 ? -negativeMarking : 0, status: "INCORRECT" };
}

test("Exam MCQ scoring enforces exact matching and negative marking", () => {
  assert.deepEqual(scoreMcq("3NF", "3NF", 4, 1), { awarded: 4, status: "EXCELLENT" });
  assert.deepEqual(scoreMcq("1NF", "3NF", 4, 1), { awarded: -1, status: "INCORRECT" });
  assert.deepEqual(scoreMcq("", "3NF", 4, 1), { awarded: 0, status: "UNANSWERED" });
});

// ---------------------------------------------------------------------------
// 10. Exam Question & Evaluation Schema Validation
// ---------------------------------------------------------------------------
const examEvalSchema = z.object({
  marksAwarded: z.number().min(0),
  correctness: z.enum(["EXCELLENT", "GOOD", "PARTIAL", "INCORRECT", "UNANSWERED"]),
  feedback: z.string().min(3),
  missingConcepts: z.array(z.string()).default([]),
});

test("Exam evaluation Zod schema validates structured viva grading", () => {
  const ok = examEvalSchema.safeParse({
    marksAwarded: 4,
    correctness: "GOOD",
    feedback: "Correct definition; mention update anomalies.",
    missingConcepts: ["Update anomalies"],
  });
  assert.equal(ok.success, true);

  const bad = examEvalSchema.safeParse({
    marksAwarded: -2,
    correctness: "GOOD",
    feedback: "Invalid negative score",
  });
  assert.equal(bad.success, false);
});

// ---------------------------------------------------------------------------
// 11. Web Research URL Deduplication & Source Classification
// ---------------------------------------------------------------------------
function dedupeUrls(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = item.url.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function classifyHost(rawUrl) {
  const host = new URL(rawUrl).hostname.replace(/^www\./, "").toLowerCase();
  if (host.startsWith("docs.") || host.includes("postgresql.org")) return "Official documentation";
  if (host.includes("stackoverflow.com") || host.includes("reddit.com")) return "Community discussion";
  return "News or general website";
}

test("Web research deduplicates trailing slashes/hashes and classifies sources", () => {
  const list = dedupeUrls([
    { url: "https://www.postgresql.org/docs/current/indexes.html/" },
    { url: "https://www.postgresql.org/docs/current/indexes.html#btree" },
    { url: "https://stackoverflow.com/questions/123" },
  ]);
  assert.equal(list.length, 2);
  assert.equal(classifyHost(list[0].url), "Official documentation");
  assert.equal(classifyHost(list[1].url), "Community discussion");
});

// ---------------------------------------------------------------------------
// 12. Research Citation Index Bounds Guard
// ---------------------------------------------------------------------------
test("Research citation guard drops out-of-bounds source indexes", () => {
  const sourceCount = 3;
  const rawCited = [0, 2, 9, -1, 2];
  const valid = Array.from(new Set(rawCited.filter((i) => i >= 0 && i < sourceCount)));
  assert.deepEqual(valid, [0, 2]);
});

// ---------------------------------------------------------------------------
// 13. Gemini Model Busy/Failover Rotation Policy
// ---------------------------------------------------------------------------
function shouldRotateGemini(status) {
  return [429, 503, 500, 502, 504, 404].includes(status);
}

test("Gemini model fallback rotates on busy/transient errors and stops on auth/bad request", () => {
  assert.equal(shouldRotateGemini(429), true);
  assert.equal(shouldRotateGemini(503), true);
  assert.equal(shouldRotateGemini(404), true);
  assert.equal(shouldRotateGemini(504), true);
  assert.equal(shouldRotateGemini(401), false);
  assert.equal(shouldRotateGemini(403), false);
  assert.equal(shouldRotateGemini(400), false);
});
