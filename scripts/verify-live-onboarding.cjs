// Operational check with real AI and a disposable subject-only learner.
require('./register-ts.cjs');
const { randomUUID } = require('node:crypto');
const { request } = require('@playwright/test');
const { prisma } = require('../src/lib/db/prisma.ts');
const origin = 'https://sunodocs.suvamoy.online';
let userId, client;
(async () => {
  try {
    client = await request.newContext();
    const signup = await client.post(origin + '/api/auth/register', { headers: { origin }, data: { name: 'Onboarding verification', email: `onboarding_${randomUUID()}@example.invalid`, password: randomUUID() + 'Aa1!' } });
    const registered = await signup.json();
    if (signup.status() !== 201) throw new Error('Verification account could not be created');
    userId = registered.data.user.id;
    const documentMode = process.argv.includes('--document');
    let documentId;
    if (documentMode) {
      // Owned, indexed text fixture: this tests onboarding, not PDF ingestion.
      const doc = await prisma.document.create({ data: { userId, title: 'Original DSA onboarding fixture', originalFilename: 'fixture.pdf',
        cloudinaryPublicId: `verification-only-${randomUUID()}`, fileSizeBytes: 100, pageCount: 3, status: 'COMPLETED' } });
      documentId = doc.id;
      for (const [i, content] of [
        'An array stores a sequence of elements using indices. Constant-time indexing selects an element by position. Linear search scans elements and has O(n) time complexity.',
        'A linked list stores values in nodes connected by links. A stack uses last-in first-out access. A queue uses first-in first-out access.',
        'Binary search halves a sorted search range and takes O(log n) time. Sorting arranges elements in an order. Merge sort splits sequences, sorts subproblems and merges sorted results.',
      ].entries()) {
        const page = await prisma.documentPage.create({ data: { documentId, pageNumber: i + 1, content } });
        await prisma.documentChunk.create({ data: { documentId, pageId: page.id, pageNumber: i + 1, chunkIndex: i, content } });
      }
    }
    const response = await client.post(origin + '/api/adaptive-learning/onboarding', { headers: { origin }, timeout: 180000, data: {
      subject: process.env.VERIFICATION_SUBJECT || 'Data Structures and Algorithms', mode: documentMode ? 'DOCUMENT' : 'SUBJECT', documentIds: documentMode ? [documentId] : [], level: 'BEGINNER',
      goals: 'Prepare for technical interviews and understand arrays, linked lists, stacks, queues, trees, sorting, and algorithm complexity.',
      dailyMinutes: 45, language: process.env.VERIFICATION_LANGUAGE || 'en-IN', activities: ['LEARN', 'QUIZ', 'REVISION'],
    } });
    console.log('Onboarding HTTP', response.status());
    const result = await response.json();
    if (!response.ok()) { console.log(JSON.stringify(result)); process.exitCode = 1; return; }
    const overviewResponse = await client.get(origin + '/api/adaptive-learning/overview', { maxRetries: 2, timeout: 60000 });
    const overview = await overviewResponse.json();
    if (!overviewResponse.ok() || !overview.data?.concepts?.length) throw new Error('Curriculum was not persisted');
    if (overview.data.mastery.estimate !== null) throw new Error('Cold-start mastery must remain unassessed');
    console.log(JSON.stringify({ subjectId: result.data.id, concepts: overview.data.concepts.length, studyTasks: overview.data.tasks.length, mastery: 'Not Assessed' }));
  } finally {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await client?.dispose(); await prisma.$disconnect();
  }
})().catch(error => { console.error(error.message.split('\n')[0]); process.exitCode = 1; });
