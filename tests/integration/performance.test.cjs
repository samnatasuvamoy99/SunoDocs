const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
if (process.env.DIRECT_URL) process.env.DATABASE_URL = process.env.DIRECT_URL;
const { prisma } = require('../../src/lib/db/prisma.ts');
const { documentRepository } = require('../../src/repositories/document.repository.ts');
const { chatRepository } = require('../../src/repositories/chat.repository.ts');
const { documentService } = require('../../src/services/document.service.ts');
const { indexDocumentChunks } = require('../../src/lib/rag/retrieval.ts');
const prefix = 'perf_test_' + randomUUID();
let owner, doc;
const pages = [{ pageNumber: 1, content: 'Temperature at 30 seconds is 50 C.', markdown: '', tokenCount: 10, hasImages: false, ocrMetadata: { blockCount: 1, layoutTags: ['paragraph'] } }];
before(async () => {
  owner = await prisma.user.create({ data: { id: prefix, name: 'Performance integration fixture', email: prefix + '@example.invalid' } });
  doc = await prisma.document.create({ data: { userId: owner.id, title: prefix, originalFilename: 'fixture.pdf', cloudinaryPublicId: `sunodocs/users/${owner.id}/fixture`, fileSizeBytes: 100, pageCount: 1, status: 'PROCESSING' } });
});
beforeEach(async () => {
  await prisma.documentChunk.deleteMany({ where: { documentId: doc.id } });
  await prisma.documentPage.deleteMany({ where: { documentId: doc.id } });
  await prisma.notification.deleteMany({ where: { userId: owner.id } });
  await prisma.document.update({ where: { id: doc.id }, data: { status: 'PROCESSING', sarvamBatchMeta: {} } });
});
after(async () => { await prisma.user.deleteMany({ where: { id: prefix } }); await prisma.$disconnect(); });

test('ready documents have searchable text before embeddings, and enrichment preserves citation IDs', async t => {
  let calls = 0;
  t.mock.method(global, 'fetch', async (_url, options) => {
    calls++;
    const inputs = JSON.parse(options.body).input;
    return Response.json({ data: inputs.map((_, index) => ({ index, embedding: [1, ...Array(767).fill(0)] })) });
  });
  const saved = await documentRepository.saveExtractedPagesAndComplete(doc.id, owner.id, doc.title, pages, {});
  assert.equal(saved.status, 'COMPLETED');
  const initial = await prisma.documentChunk.findMany({ where: { documentId: doc.id } });
  assert.ok(initial.length > 0); assert.equal(calls, 0);
  const result = await indexDocumentChunks(doc.id);
  assert.equal(result.embeddedCount, initial.length);
  const enriched = await prisma.documentChunk.findMany({ where: { documentId: doc.id } });
  assert.deepEqual(enriched.map(row => row.id), initial.map(row => row.id));
  const before = calls;
  await indexDocumentChunks(doc.id);
  assert.equal(calls, before);
});

test('overlapping completion cannot republish citation IDs or duplicate ready notifications', async () => {
  await Promise.all([
    documentRepository.saveExtractedPagesAndComplete(doc.id, owner.id, doc.title, pages, {}),
    documentRepository.saveExtractedPagesAndComplete(doc.id, owner.id, doc.title, pages, {}),
  ]);
  const initial = await prisma.documentChunk.findMany({ where: { documentId: doc.id } });
  await documentRepository.saveExtractedPagesAndComplete(doc.id, owner.id, doc.title, pages, {});
  assert.deepEqual((await prisma.documentChunk.findMany({ where: { documentId: doc.id } })).map(row => row.id), initial.map(row => row.id));
  assert.equal(await prisma.notification.count({ where: { userId: owner.id, type: 'DOCUMENT_READY' } }), 1);
});

test('atomic chat turns preserve user/assistant order and roll back on invalid conversations', async () => {
  const conversation = await chatRepository.createConversation({ userId: owner.id, documentId: doc.id, title: 'Test', language: 'EN_IN' });
  const message = await chatRepository.addTurn({ conversationId: conversation.id, question: 'Question', answer: 'Answer', language: 'EN_IN', sources: [], modelUsed: 'mock' });
  assert.equal(message.role, 'ASSISTANT');
  assert.deepEqual((await chatRepository.getRecentMessages(conversation.id)).map(row => row.role), ['USER', 'ASSISTANT']);
  const invalidId = prefix + '_invalid';
  await assert.rejects(chatRepository.addTurn({ conversationId: invalidId, question: 'Question', answer: 'Answer', language: 'EN_IN', sources: [], modelUsed: 'mock' }));
  assert.equal(await prisma.message.count({ where: { conversationId: invalidId } }), 0);
});

test('overlapping provider status checks issue only one parse-job poll', async t => {
  await prisma.document.update({ where: { id: doc.id }, data: { sarvamBatchMeta: { batches: [{ index: 0, pageStart: 1, pageEnd: 1, jobId: 'mock-job', status: 'running' }] } } });
  let calls = 0;
  t.mock.method(global, 'fetch', async () => { calls++; return Response.json({ job_id: 'mock-job', status: 'running' }); });
  const [first, second] = await Promise.all([documentService.pollAndSyncStatus(doc.id, owner.id), documentService.pollAndSyncStatus(doc.id, owner.id)]);
  assert.equal(first.status, 'PROCESSING'); assert.deepEqual(first, second); assert.equal(calls, 1);
});
