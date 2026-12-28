const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PDFDocument } = require('pdf-lib');
// Integration fixtures use the direct endpoint to avoid transaction pooling timeouts.
if (process.env.DIRECT_URL) process.env.DATABASE_URL = process.env.DIRECT_URL;
const { prisma } = require('../../src/lib/db/prisma.ts');
const { processNextVisualPage, getVisualProgress, refreshVisualEvidence } = require('../../src/services/visual.service.ts');
const { retrieveVisualEvidence } = require('../../src/lib/visual/retrieval.ts');
const { chatService } = require('../../src/services/chat.service.ts');

const prefix = 'visual_test_' + randomUUID();
let owner, stranger, doc, page, pdf;
const element = { type: 'DIAGRAM', boundingBox: { x: 100, y: 100, width: 800, height: 800 }, description: 'A battery, resistor and switch form a series electrical circuit.', labels: ['battery', 'resistor', 'switch'] };
element.evidence = { objects: ['battery', 'resistor', 'open switch'], visibleLabels: ['12 V', '6 ohm'], relationships: ['single series loop'], uncertainties: [], textConflicts: [], table: null, graph: null, equation: null, circuit: { topology: 'SINGLE_SERIES_LOOP', switchStates: ['OPEN'], path: 'BROKEN', voltageV: 12, resistanceOhm: 6, singleSourceAndResistor: true, indicatedDirection: null, polarityVisible: false } };
const dependencies = {
  readPdf: async () => pdf,
  analyze: async () => ({ elements: [element], model: 'mock-vision' }),
  embeddings: () => ({ modelName: 'mock-embedding', dimensions: 768, embedTexts: async texts => texts.map(() => [1, ...Array(767).fill(0)]) }),
};

before(async () => {
  if (!process.env.DATABASE_URL) throw new Error('Integration tests require DATABASE_URL.');
  // These tests use dedicated fixtures; AI calls are mocked.
  owner = await prisma.user.create({ data: { id: prefix, name: 'Visual integration fixture', email: prefix + '@example.invalid' } });
  stranger = await prisma.user.create({ data: { id: prefix + '_stranger', name: 'Other fixture', email: prefix + '_stranger@example.invalid' } });
  doc = await prisma.document.create({ data: { userId: owner.id, title: prefix, originalFilename: 'fixture.pdf', cloudinaryPublicId: `sunodocs/users/${owner.id}/documents/fixture`, fileSizeBytes: 100, pageCount: 1, status: 'COMPLETED' } });
  page = await prisma.documentPage.create({ data: { documentId: doc.id, pageNumber: 1, content: 'Battery resistor switch series circuit.', hasImages: true } });
  pdf = await PDFDocument.create(); pdf.addPage();
});
beforeEach(async () => {
  await prisma.documentVisualElement.deleteMany({ where: { documentId: doc.id } });
  await prisma.documentPage.update({ where: { id: page.id }, data: { visualStatus: 'PENDING', visualAttempts: 0, visualError: null, hasImages: true } });
});
after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [prefix, prefix + '_stranger'] } } });
  await prisma.$disconnect();
});

test('ownership prevents processing and progress access', async () => {
  let called = false;
  await processNextVisualPage(doc.id, stranger.id, { ...dependencies, readPdf: async () => { called = true; return pdf; } });
  assert.equal(called, false);
  assert.equal(await getVisualProgress(doc.id, stranger.id), null);
});

test('primary document ownership is checked even when an owned document list is supplied', async t => {
  t.mock.method(global, 'fetch', async () => new Response('{}', { status: 400 }));
  const foreignDoc = await prisma.document.create({ data: { userId: stranger.id, title: 'Foreign fixture', originalFilename: 'foreign.pdf', cloudinaryPublicId: `sunodocs/users/${stranger.id}/documents/foreign`, fileSizeBytes: 100, pageCount: 1, status: 'COMPLETED' } });
  await assert.rejects(chatService.askDocument({ userId: owner.id, documentId: foreignDoc.id, documentIds: [doc.id], question: 'Explain the circuit diagram', language: 'en-IN' }), error => error.code === 'NOT_FOUND');
  assert.equal(await prisma.conversation.count({ where: { userId: owner.id, documentId: foreignDoc.id } }), 0);
});

test('processing persists original page, crop, model metadata and a 768-dimensional vector', async () => {
  await processNextVisualPage(doc.id, owner.id, dependencies);
  const saved = await prisma.documentVisualElement.findFirst({ where: { documentId: doc.id } });
  assert.equal(saved.pageNumber, 1);
  assert.deepEqual(saved.boundingBox, element.boundingBox);
  assert.equal(saved.modelUsed, 'mock-vision');
  assert.equal(saved.processingMetadata.source, 'original-private-pdf');
  assert.equal(saved.processingMetadata.evidenceVersion, 2);
  assert.equal(saved.processingMetadata.evidence.circuit.path, 'BROKEN');
  const [vector] = await prisma.$queryRaw`SELECT vector_dims(embedding) AS dimensions FROM "DocumentVisualElement" WHERE id = ${saved.id}`;
  assert.equal(vector.dimensions, 768);
  await processNextVisualPage(doc.id, owner.id, dependencies);
  assert.equal(await prisma.documentVisualElement.count({ where: { documentId: doc.id } }), 1);
});

test('provider failures are retryable and keep text document completed', async () => {
  await processNextVisualPage(doc.id, owner.id, { ...dependencies, analyze: async () => { throw new Error('Mock 429'); } });
  assert.equal((await prisma.documentPage.findUnique({ where: { id: page.id } })).visualStatus, 'FAILED');
  await prisma.documentPage.update({ where: { id: page.id }, data: { updatedAt: new Date(Date.now() - 31000) } });
  await processNextVisualPage(doc.id, owner.id, dependencies);
  const recovered = await prisma.documentPage.findUnique({ where: { id: page.id } });
  assert.equal(recovered.visualStatus, 'COMPLETED');
  assert.equal(recovered.visualAttempts, 2);
  assert.equal((await prisma.document.findUnique({ where: { id: doc.id } })).status, 'COMPLETED');
});

test('stale claims recover and exhausted claims become terminal failures', async () => {
  await prisma.documentPage.update({ where: { id: page.id }, data: { visualStatus: 'PROCESSING', visualAttempts: 1, updatedAt: new Date(Date.now() - 130000) } });
  await processNextVisualPage(doc.id, owner.id, dependencies);
  assert.equal((await getVisualProgress(doc.id, owner.id)).completed, 1);
  await prisma.documentPage.update({ where: { id: page.id }, data: { visualStatus: 'PROCESSING', visualAttempts: 3, updatedAt: new Date(Date.now() - 130000) } });
  await processNextVisualPage(doc.id, owner.id, dependencies);
  assert.equal((await getVisualProgress(doc.id, owner.id)).failed, 1);
});

test('embedding failure still persists FTS evidence and retrieval excludes other owners', async () => {
  await processNextVisualPage(doc.id, owner.id, { ...dependencies, embeddings: () => ({ modelName: 'mock', dimensions: 768, embedTexts: async () => { throw new Error('offline'); } }) });
  const originalFetch = global.fetch;
  global.fetch = async () => new Response('{}', { status: 400 });
  try {
    const own = await retrieveVisualEvidence({ userId: owner.id, documentIds: [doc.id], query: 'battery resistor circuit' });
    assert.equal(own.length, 1);
    assert.equal(own[0].evidence.circuit.switchStates[0], 'OPEN');
    const other = await retrieveVisualEvidence({ userId: stranger.id, documentIds: [doc.id], query: 'battery resistor circuit' });
    assert.equal(other.length, 0);
  } finally { global.fetch = originalFetch; }
});

test('refreshing legacy evidence checks ownership and preserves active worker claims', async () => {
  await processNextVisualPage(doc.id, owner.id, dependencies);
  await prisma.documentVisualElement.updateMany({ where: { documentId: doc.id }, data: { processingMetadata: { source: 'old-description-only' } } });
  assert.equal((await getVisualProgress(doc.id, owner.id)).legacyElements, 1);
  assert.equal((await refreshVisualEvidence(doc.id, stranger.id)).count, 0);
  assert.equal((await refreshVisualEvidence(doc.id, owner.id)).count, 1);
  await prisma.documentPage.update({ where: { id: page.id }, data: { visualStatus: 'PROCESSING', visualAttempts: 1 } });
  assert.equal((await refreshVisualEvidence(doc.id, owner.id)).count, 0);
  assert.equal((await prisma.documentPage.findUnique({ where: { id: page.id } })).visualAttempts, 1);
});

test('concurrent workers do not duplicate vision processing', async () => {
  let calls = 0;
  const concurrent = { ...dependencies, analyze: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 100)); return { elements: [element], model: 'mock' }; } };
  await Promise.all([processNextVisualPage(doc.id, owner.id, concurrent), processNextVisualPage(doc.id, owner.id, concurrent)]);
  assert.equal(calls, 1);
  assert.equal(await prisma.documentVisualElement.count({ where: { documentId: doc.id } }), 1);
});

test('Reader important-points requests use page text despite legacy visuals or malformed AI formatting', async t => {
  const studyChat = require('../../src/lib/gemini/study-chat.ts');
  const fixture = await prisma.document.create({ data: { userId: owner.id, title: 'Original text-summary fixture', originalFilename: 'notes.pdf', cloudinaryPublicId: randomUUID(), fileSizeBytes: 100, pageCount: 5, status: 'COMPLETED' } });
  try {
    const p = await prisma.documentPage.create({ data: { documentId: fixture.id, pageNumber: 5, content: 'RAG retrieves document passages. Transformers use attention.', visualStatus: 'FAILED' } });
    const c = await prisma.documentChunk.create({ data: { documentId: fixture.id, pageId: p.id, pageNumber: 5, chunkIndex: 0, content: p.content } });
    const unrelated = await prisma.documentPage.create({ data: { documentId: fixture.id, pageNumber: 1, content: 'Unrelated introduction.' } });
    await prisma.documentChunk.create({ data: { documentId: fixture.id, pageId: unrelated.id, pageNumber: 1, chunkIndex: 1, content: unrelated.content } });
    await prisma.documentVisualElement.create({ data: { documentId: fixture.id, pageId: p.id, pageNumber: 5, ordinal: 0, type: 'DIAGRAM', boundingBox: { x: 0, y: 0, width: 500, height: 500 }, description: 'RAG pipeline illustration', modelUsed: 'legacy', processingMetadata: {} } });
    t.mock.method(global, 'fetch', async () => { throw new Error('Text summaries must not call vision or embeddings when page context exists'); });
    let malformed = false;
    t.mock.method(studyChat, 'createStudyChatCompletion', async request => {
      assert.match(request.messages.at(-1).content, /Page 5/);
      assert.doesNotMatch(request.messages.at(-1).content, /Unrelated introduction/);
      return { content: malformed ? '{"answer":' : JSON.stringify({ answer: 'RAG retrieves passages; transformers use attention.', citedChunkIds: [c.id], circuitConclusions: 'invalid' }), model: 'mock' };
    });
    for (const bad of [false, true]) {
      malformed = bad;
      const answer = await chatService.askDocument({ userId: owner.id, documentId: fixture.id, question: 'Give me important points', currentPage: 5, language: 'en-IN' });
      assert.match(answer.message.content, /RAG/);
      assert.doesNotMatch(answer.message.content, /not enough verified visual/);
      assert.ok(answer.sources.length > 0);
      assert.ok(answer.sources.every(source => source.documentId === fixture.id && source.pageNumber === 5));
    }
    const topicAnswer = await chatService.askDocument({ userId: owner.id, documentId: fixture.id, question: 'Explain RAG', currentPage: 5, language: 'en-IN' });
    assert.match(topicAnswer.message.content, /RAG/);
    assert.ok(topicAnswer.sources.length > 0);
    assert.ok(topicAnswer.sources.every(source => source.pageNumber === 5 && source.documentId === fixture.id));
  } finally { await prisma.document.delete({ where: { id: fixture.id } }); }
});
