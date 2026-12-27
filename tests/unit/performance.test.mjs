import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const { mapConcurrent, singleFlight } = require("../../src/lib/utils/async.ts");
const { buildRuntimeDatabaseUrl } = require("../../src/lib/db/config.ts");
const { createQueryEmbedding } = require("../../src/lib/rag/query-embedding.ts");
const { retrieveRelevantChunks } = require("../../src/lib/rag/retrieval.ts");
const { retrieveVisualEvidence } = require("../../src/lib/visual/retrieval.ts");
const { chunkRepository } = require("../../src/repositories/chunk.repository.ts");
const database = require("../../src/lib/db/prisma.ts");

test("Neon connections keep modern prepared statements, bounded pools and explicit overrides", () => {
  const url = new URL(buildRuntimeDatabaseUrl("postgresql://user:pass@ep-test-pooler.aws.neon.tech/db"));
  assert.equal(url.searchParams.has("pgbouncer"), false);
  assert.equal(url.searchParams.get("connection_limit"), "5");
  const explicit = new URL(buildRuntimeDatabaseUrl("postgresql://user:pass@ep-test-pooler.aws.neon.tech/db?pgbouncer=true&connection_limit=2"));
  assert.equal(explicit.searchParams.get("pgbouncer"), "true");
  assert.equal(explicit.searchParams.get("connection_limit"), "2");
  assert.equal(new URL(buildRuntimeDatabaseUrl("postgresql://u:p@other-pooler.example/db")).searchParams.get("pgbouncer"), "true");
});

test("bounded batch execution overlaps work without exceeding provider concurrency", async () => {
  let running = 0, peak = 0;
  const results = await mapConcurrent([1, 2, 3, 4], 2, async value => {
    peak = Math.max(peak, ++running);
    await new Promise(resolve => setTimeout(resolve, 5)); running--;
    return value * 2;
  });
  assert.equal(peak, 2);
  assert.deepEqual(results, [2, 4, 6, 8]);
});

test("overlapping sync work is shared but failures and settled results are not cached", async () => {
  const run = singleFlight(); let calls = 0;
  const action = async () => { calls++; await new Promise(resolve => setTimeout(resolve, 5)); return calls; };
  assert.deepEqual(await Promise.all([run("u1:doc", action), run("u1:doc", action)]), [1, 1]);
  assert.equal(await run("u1:doc", action), 2);
  await assert.rejects(run("u1:doc", async () => { throw new Error("temporary"); }));
  assert.equal(await run("u1:doc", action), 3);
  await run("u2:doc", action);
  assert.equal(calls, 4);
});

test("text and visual search share one query embedding, including a failed embedding", async t => {
  const previous = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "mock-key";
  t.after(() => { if (previous === undefined) delete process.env.SARVAM_API_KEY; else process.env.SARVAM_API_KEY = previous; });
  let calls = 0, failing = false;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return failing ? new Response("{}", { status: 400 }) : Response.json({ data: [{ index: 0, embedding: [1, ...Array(767).fill(0)] }] });
  });
  t.mock.method(chunkRepository, "searchByVector", async () => []);
  t.mock.method(chunkRepository, "searchByFullText", async () => [{ id: "c", documentId: "d", pageNumber: 1, chunkIndex: 0, content: "Grounded text", tokenCount: 3, rank: 1 }]);
  const original = database.prisma;
  database.prisma = { $queryRaw: async () => [] };
  t.after(() => { database.prisma = original; });
  for (const fail of [false, true]) {
    failing = fail;
    const queryEmbedding = createQueryEmbedding("question");
    const [text] = await Promise.all([
      retrieveRelevantChunks({ userId: "u", documentIds: ["d"], query: "question", queryEmbedding }),
      retrieveVisualEvidence({ userId: "u", documentIds: ["d"], query: "question", queryEmbedding }),
    ]);
    assert.equal(text.chunks[0].id, "c");
  }
  assert.equal(calls, 2); // One per request, rather than one per retrieval leg.
});
