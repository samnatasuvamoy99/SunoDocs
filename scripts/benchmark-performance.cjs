// Real database/authentication measurements with mocked AI; no paid AI calls.
require('./register-ts.cjs');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { PrismaClient } = require('@prisma/client');
const { buildRuntimeDatabaseUrl } = require('../src/lib/db/config.ts');
const url = new URL(buildRuntimeDatabaseUrl(process.env.DATABASE_URL));
if (process.argv.includes('--modern-pooler')) url.searchParams.delete('pgbouncer');
if (process.argv.includes('--legacy-pooler')) url.searchParams.set('pgbouncer', 'true');
url.searchParams.set('connection_limit', '5');
const db = new PrismaClient({ datasourceUrl: url.toString(), log: [{ level: 'query', emit: 'event' }] });
global.__sunodocsPrisma = db;
let queries = 0;
db.$on('query', () => queries++);
const { auth } = require('../src/lib/auth/auth.ts');
const { betterAuth } = require('better-auth');
const { chatService } = require('../src/services/chat.service.ts');
const label = process.argv[2] || 'measurement';
const prefix = 'perf_' + randomUUID();
const password = randomUUID() + 'Aa1!';
let owner;
const report = { label, authentication: {}, chat: [] };
async function measure(action) {
  const start = performance.now(), before = queries;
  const value = await action();
  return { value, ms: Math.round(performance.now() - start), sqlQueries: queries - before };
}
(async () => {
  owner = (await auth.api.signUpEmail({ body: { name: 'Performance fixture', email: prefix + '@example.invalid', password } })).user;
  for (const joins of [false, true]) {
    const configured = betterAuth({ ...auth.options, advanced: { ...auth.options.advanced, database: { joins } } });
    const signed = await measure(() => configured.api.signInEmail({ asResponse: true, body: { email: owner.email, password } }));
    if (!signed.value.ok) throw new Error('Fixture sign-in failed.');
    const cookie = signed.value.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    const sessions = [];
    for (let i = 0; i < 2; i++) {
      const session = await measure(() => configured.api.getSession({ headers: new Headers({ cookie }) }));
      if (session.value?.user.id !== owner.id) throw new Error('Session verification failed.');
      sessions.push({ ms: session.ms, sqlQueries: session.sqlQueries });
    }
    report.authentication[joins ? 'joins' : 'separate'] = { loginMs: signed.ms, loginSqlQueries: signed.sqlQueries, sessions };
  }
  const doc = await db.document.create({ data: { userId: owner.id, title: 'Performance fixture', originalFilename: 'fixture.pdf', cloudinaryPublicId: `sunodocs/users/${owner.id}/fixture`, fileSizeBytes: 100, pageCount: 1, status: 'COMPLETED' } });
  const page = await db.documentPage.create({ data: { documentId: doc.id, pageNumber: 1, content: 'Temperature table: at 30 seconds the temperature is 50 C.', visualStatus: 'COMPLETED' } });
  const chunk = await db.documentChunk.create({ data: { documentId: doc.id, pageId: page.id, pageNumber: 1, chunkIndex: 0, content: page.content } });
  const visual = await db.documentVisualElement.create({ data: { documentId: doc.id, pageId: page.id, pageNumber: 1, ordinal: 0, type: 'TABLE', description: page.content, boundingBox: { x: 0, y: 0, width: 1000, height: 1000 }, modelUsed: 'mock', processingMetadata: { evidenceVersion: 2, evidence: { objects: ['table'], visibleLabels: ['30 s', '50 C'], relationships: [], uncertainties: [], textConflicts: [], circuit: null, graph: null, equation: null, table: { headers: ['Time (s)', 'Temperature (C)'], rows: [['30', '50']], units: ['s', 'C'] } } } } });
  const vector = `[${[1, ...Array(767).fill(0)].join(',')}]`;
  const model = process.env.SARVAM_EMBEDDING_MODEL || 'embeddinggemma-2';
  await db.$executeRaw`UPDATE "DocumentChunk" SET "embedding" = ${vector}::vector, "embeddingModel" = ${model} WHERE id = ${chunk.id}`;
  await db.$executeRaw`UPDATE "DocumentVisualElement" SET "embedding" = ${vector}::vector, "embeddingModel" = ${model} WHERE id = ${visual.id}`;
  let embeddingCalls = 0;
  const originalFetch = global.fetch;
  global.fetch = async url => {
    await new Promise(resolve => setTimeout(resolve, 100));
    if (String(url).includes('/embeddings')) { embeddingCalls++; return Response.json({ data: [{ index: 0, embedding: [1, ...Array(767).fill(0)] }] }); }
    return Response.json({ model: 'mock-answer', choices: [{ message: { content: JSON.stringify({ answer: 'At 30 seconds the temperature is 50 C.', citedChunkIds: [chunk.id], citedVisualIds: [visual.id] }) } }] });
  };
  try {
    for (let i = 0; i < 2; i++) {
      const before = embeddingCalls;
      const result = await measure(() => chatService.askDocument({ userId: owner.id, documentId: doc.id, question: 'What temperature is shown in the table at 30 seconds?', language: 'en-IN' }));
      if (!result.value.sources.some(source => source.visualElementId === visual.id)) throw new Error('Benchmark lost its verified visual citation.');
      report.chat.push({ ms: result.ms, sqlQueries: result.sqlQueries, embeddingCalls: embeddingCalls - before });
    }
  } finally { global.fetch = originalFetch; }
  fs.mkdirSync('artifacts', { recursive: true });
  fs.writeFileSync(`artifacts/performance-${label}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(async () => {
  if (owner) await db.user.deleteMany({ where: { id: owner.id } });
  await db.$disconnect();
});
