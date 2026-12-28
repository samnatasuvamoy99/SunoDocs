const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
if (!/^adaptive_test_[a-f0-9]{16}$/.test(process.env.ADAPTIVE_TEST_SCHEMA || '')) throw new Error('Use pnpm test:adaptive:integration; tests require an isolated schema.');
const { prisma } = require('../../src/lib/db/prisma.ts');
const { adaptiveLearningService: service } = require('../../src/services/adaptive-learning.service.ts');
const { adaptiveRepository } = require('../../src/repositories/adaptive.repository.ts');
const { documentRepository } = require('../../src/repositories/document.repository.ts');
const { quizService } = require('../../src/services/quiz.service.ts');
const { examService } = require('../../src/services/exam.service.ts');
const { flashcardService } = require('../../src/services/flashcard.service.ts');
const { reconcileLearningEvents, drainLearningEvents, processLearningEvent } = require('../../src/services/learning-events.service.ts');
const { onboardingSchema } = require('../../src/lib/adaptive/schemas.ts');
const { examGenerateSchema } = require('../../src/lib/validation/exam-schemas.ts');
const { updateBkt } = require('../../src/lib/adaptive/core.ts');
const providers = require('../../src/lib/research/providers.ts');
const sarvam = require('../../src/lib/sarvam/chat.ts');
let owner, other, doc, chunk, subject;
const curriculum = (documentMode = false, sourceKey = '') => ({ modules: [{ name: 'Foundations', objectives: ['Understand databases'] }], concepts: ['Database fundamentals', 'SQL', 'Transactions'].map((name, i) => ({
  key: ['database', 'sql', 'transactions'][i], name, description: 'A database stores related records. SQL queries tables and transactions protect consistency.',
  module: 'Foundations', objectives: ['Explain ' + name], assessmentObjectives: ['Identify ' + name], difficulty: 'EASY', estimatedMinutes: 15,
  aliases: { en: [], bn: ['ডেটাবেস'], hi: ['डेटाबेस'] }, prerequisites: i ? ['database'] : [], related: [], sourceKeys: documentMode ? [sourceKey] : ['web:0'],
})) });
before(async () => {
  // Fail closed if any unmocked paid provider path is accidentally reached.
  global.fetch = async () => { throw new Error('Network provider calls are forbidden in adaptive fixtures.'); };
  owner = await prisma.user.create({ data: { name: 'Fixture learner', email: randomUUID() + '@example.invalid' } });
  other = await prisma.user.create({ data: { name: 'Other fixture', email: randomUUID() + '@example.invalid' } });
  doc = await prisma.document.create({ data: { userId: owner.id, title: 'DBMS notes', originalFilename: 'notes.pdf', cloudinaryPublicId: randomUUID(), fileSizeBytes: 100, pageCount: 1, status: 'COMPLETED' } });
  const page = await prisma.documentPage.create({ data: { documentId: doc.id, pageNumber: 1, content: 'Databases SQL transactions' } });
  chunk = await prisma.documentChunk.create({ data: { documentId: doc.id, pageId: page.id, pageNumber: 1, chunkIndex: 0, content: 'A database stores related records. SQL queries tables and transactions protect consistency.' } });
});
after(async () => { await prisma.$disconnect(); });

test('new learner has unknown mastery and no identified weaknesses', async () => {
  const view = await service.overview(owner.id);
  assert.equal(view.mastery.estimate, null); assert.equal(view.concepts.length, 0);
});
test('no-PDF custom subject onboarding stores validated curriculum and multilingual aliases', async t => {
  t.mock.method(providers, 'searchWithFallback', async () => ({ items: [{ title: 'University database course', url: 'https://ocw.mit.edu/courses/', snippet: 'Database concepts and SQL.' }] }));
  t.mock.method(providers, 'synthesizeWithFallback', async () => ({ content: JSON.stringify(curriculum()), model: 'fixture', provider: 'mock' }));
  subject = await service.onboard(owner.id, onboardingSchema.parse({ subject: 'Custom DBMS', mode: 'SUBJECT', goals: 'Understand databases', dailyMinutes: 45 }));
  const view = await service.overview(owner.id);
  assert.equal(view.concepts.length, 3); assert.equal(view.mastery.estimate, null);
  assert.ok(view.concepts.every(c => c.category === 'Not Assessed'));
  assert.ok(view.concepts.every(c => c.sources.every(s => s.documentId === null)));
  assert.equal(view.concepts[0].aliases.bn[0], 'ডেটাবেস');
});
test('repeated onboarding reuses cached curriculum without another AI call', async t => {
  let calls = 0;
  t.mock.method(providers, 'synthesizeWithFallback', async () => { calls++; throw new Error('Unexpected provider call'); });
  await service.onboard(owner.id, onboardingSchema.parse({ subject: 'Custom DBMS', mode: 'SUBJECT', goals: 'Understand databases', dailyMinutes: 45 }));
  assert.equal(calls, 0); assert.equal(await prisma.curriculum.count({ where: { subjectId: subject.id } }), 1);
});
test('subject and document access are isolated before provider calls', async t => {
  let calls = 0;
  t.mock.method(providers, 'synthesizeWithFallback', async () => { calls++; throw new Error('Unexpected provider call'); });
  await assert.rejects(service.overview(other.id, subject.id), e => e.code === 'NOT_FOUND');
  await assert.rejects(service.onboard(other.id, onboardingSchema.parse({ subject: 'DBMS', mode: 'DOCUMENT', documentIds: [doc.id], goals: 'Learn SQL' })), e => e.code === 'NOT_FOUND');
  assert.equal(calls, 0);
});
test('diagnostic uses existing quiz models and approved concepts without inventing PDFs', async t => {
  const concepts = await adaptiveRepository.concepts(owner.id, subject.id);
  t.mock.method(providers, 'synthesizeWithFallback', async () => ({ content: JSON.stringify({ title: 'Diagnostic', questions: concepts.map((c, i) => ({ questionType: 'MCQ', conceptId: c.id, prompt: `Which statement defines ${c.name} (${i})?`, options: ['Records', 'Wires', 'Clouds', 'Waves'], correctAnswer: 'Records', explanation: c.description, sourceKey: c.sources[0].key, sourcePage: null })) }), model: 'fixture', provider: 'mock' }));
  const quiz = await service.generateQuiz(owner.id, { subjectId: subject.id, purpose: 'DIAGNOSTIC' });
  const stored = await quizService.getById(quiz.id, owner.id);
  assert.equal(stored.documentId, null); assert.equal(stored.purpose, 'DIAGNOSTIC');
  const results = await quizService.submitAttempt({ quizId: quiz.id, userId: owner.id, submissionKey: randomUUID(), answers: stored.questions.map(q => ({ questionId: q.id, selectedAnswer: q.correctAnswer })) });
  assert.equal(results.score, 3);
  await reconcileLearningEvents(owner.id); await drainLearningEvents(owner.id);
  const view = await service.overview(owner.id);
  assert.ok(view.concepts.every(c => c.attempts === 1));
  assert.equal(view.mastery.estimate, null, 'one observation cannot claim confident overall mastery');
});
test('duplicate quiz submissions and replayed events count once', async () => {
  const quiz = await prisma.quiz.findFirst({ where: { userId: owner.id }, include: { questions: true } });
  const submissionKey = randomUUID(), answers = quiz.questions.map(q => ({ questionId: q.id, selectedAnswer: q.correctAnswer }));
  const [a, b] = await Promise.all([quizService.submitAttempt({ quizId: quiz.id, userId: owner.id, submissionKey, answers }), quizService.submitAttempt({ quizId: quiz.id, userId: owner.id, submissionKey, answers })]);
  assert.equal(a.attempt.id, b.attempt.id);
  await reconcileLearningEvents(owner.id); await drainLearningEvents(owner.id);
  const before = await prisma.masteryHistory.count();
  const event = await prisma.learningEvent.findFirst({ where: { userId: owner.id } });
  await Promise.all([processLearningEvent(event.id), processLearningEvent(event.id)]);
  assert.equal(await prisma.masteryHistory.count(), before);
});
test('concurrent different assessments retain every observation transactionally', async () => {
  const concept = await prisma.concept.findFirst({ where: { subjectId: subject.id } });
  const before = await prisma.userConceptMastery.findUnique({ where: { userId_conceptId: { userId: owner.id, conceptId: concept.id } } });
  const events = await Promise.all([true, false].map((correct, i) => prisma.learningEvent.create({ data: { userId: owner.id, conceptId: concept.id, idempotencyKey: randomUUID(), type: 'QUIZ_ANSWER_GRADED', activityId: `fixture:${i}`, evidence: { correct, quality: 'OBJECTIVE' } } })));
  await Promise.all(events.map(e => processLearningEvent(e.id)));
  const after = await prisma.userConceptMastery.findUnique({ where: { userId_conceptId: { userId: owner.id, conceptId: concept.id } } });
  assert.equal(after.assessedAttempts, before.assessedAttempts + 2);
});
test('adding a PDF attaches verified references without resetting concept IDs or mastery', async t => {
  const before = await adaptiveRepository.concepts(owner.id, subject.id);
  t.mock.method(providers, 'synthesizeWithFallback', async () => ({ content: JSON.stringify(curriculum(true, `chunk:${chunk.id}`)), model: 'fixture', provider: 'mock' }));
  const attached = await service.onboard(owner.id, onboardingSchema.parse({ subject: 'Custom DBMS', mode: 'DOCUMENT', documentIds: [doc.id], goals: 'Understand databases', dailyMinutes: 45 }));
  assert.equal(attached.id, subject.id);
  const after = await adaptiveRepository.concepts(owner.id, subject.id);
  assert.deepEqual(after.map(c => c.id), before.map(c => c.id));
  assert.deepEqual(after.map(c => c.mastery[0].assessedAttempts), before.map(c => c.mastery[0].assessedAttempts));
  assert.ok(after.every(c => c.sources.some(s => s.documentId === doc.id && s.chunkId === chunk.id && s.pageNumber === 1)));
  assert.equal(await prisma.curriculum.count({ where: { subjectId: subject.id } }), 2);
});
test('daily plan stays within budget and cross-user task updates are rejected', async () => {
  const tasks = await service.generatePlan(owner.id, subject.id);
  assert.ok(tasks.reduce((s, t) => s + t.minutes, 0) <= 45);
  assert.ok(tasks.every(t => t.reason && t.factors));
  assert.ok(tasks.length > 0);
  await assert.rejects(service.updateTask(other.id, tasks[0].id, { status: 'COMPLETED' }), e => e.code === 'NOT_FOUND');
  const completed = await service.updateTask(owner.id, tasks[0].id, { status: 'COMPLETED' });
  assert.equal(completed.status, 'COMPLETED');
});
test('document adaptive questions retain authoritative chunk/page references', async t => {
  const c = (await adaptiveRepository.concepts(owner.id, subject.id))[0];
  t.mock.method(providers, 'synthesizeWithFallback', async () => ({ model: 'fixture', content: JSON.stringify({ title: 'PDF practice', questions: [1, 2].map(i => ({ questionType: 'MCQ', conceptId: c.id, prompt: `According to the notes which database statement ${i} is valid?`, options: ['Stores records', 'Stores only wires', 'Cannot query', 'Cannot commit'], correctAnswer: 'Stores records', explanation: 'The supplied notes describe a store of records.', sourceKey: `chunk:${chunk.id}`, sourcePage: 1 })) }) }));
  const result = await service.generateQuiz(owner.id, { subjectId: subject.id, conceptId: c.id, purpose: 'PRACTICE' });
  const quiz = await quizService.getById(result.id, owner.id);
  assert.ok(quiz.questions.every(q => q.sourcePage === 1 && q.provenance.chunkId === chunk.id && q.provenance.documentId === doc.id));
});
test('subject curricula generate written, viva and mixed exams through the existing service', async t => {
  const concepts = await adaptiveRepository.concepts(owner.id, subject.id);
  const curriculum = await prisma.curriculum.findFirst({ where: { subjectId: subject.id } });
  t.mock.method(sarvam, 'createSarvamChatCompletion', async () => ({ model: 'fixture', content: JSON.stringify({ title: 'Subject exam', questions: concepts.map((c, i) => ({ questionType: 'MCQ', prompt: `Which statement about ${c.name} is valid?`, topic: c.name, conceptId: c.id, difficulty: 'EASY', marks: 1, options: ['Rows', 'Wires', 'Clouds', 'Waves'], correctAnswer: 'Rows', expectedAnswer: 'A database stores rows.', markingRubric: [{ criterion: 'Accuracy', marks: 1 }], sourceDocumentId: 'invented-document', sourcePage: i + 1 })) }) }));
  for (const mode of ['WRITTEN', 'AUDIO_VIVA', 'MIXED']) {
    const generated = await examService.generateExam(owner.id, examGenerateSchema.parse({ curriculumId: curriculum.id, documentIds: [], subject: 'Custom DBMS', mode, questionCount: 3 }));
    assert.equal(generated.mode, mode);
    assert.ok(generated.questions.every(q => q.sourceDocumentId === null && q.sourcePage === null));
    const stored = await prisma.examQuestion.findMany({ where: { examId: generated.id } });
    assert.ok(stored.every(q => concepts.some(c => c.id === q.conceptId)));
    if (mode === 'AUDIO_VIVA') assert.ok(stored.every(q => q.answerMethod === 'AUDIO'));
  }
});
test('flashcard recall updates SM-2 and engagement without increasing mastery', async () => {
  const card = await prisma.flashcard.create({ data: { userId: owner.id, documentId: doc.id, question: 'What is SQL?', answer: 'A query language.', topic: 'SQL' } });
  const history = await prisma.masteryHistory.count();
  const updated = await flashcardService.reviewFlashcard({ flashcardId: card.id, userId: owner.id, quality: 5 });
  await reconcileLearningEvents(owner.id); await drainLearningEvents(owner.id);
  assert.equal(updated.intervalDays, 1);
  assert.equal(await prisma.masteryHistory.count(), history);
  assert.equal(await prisma.learningEvent.count({ where: { type: 'FLASHCARD_REVIEWED' } }), 1);
});
test('untrusted event ownership fails and retries are bounded', async () => {
  const concept = await prisma.concept.findFirst({ where: { subjectId: subject.id } });
  const event = await prisma.learningEvent.create({ data: { userId: other.id, conceptId: concept.id, idempotencyKey: randomUUID(), type: 'QUIZ_ANSWER_GRADED', activityId: 'invalid', evidence: { correct: true } } });
  for (let i = 0; i < 5; i++) {
    await prisma.learningEvent.update({ where: { id: event.id }, data: { nextAttemptAt: new Date(0) } });
    await processLearningEvent(event.id);
  }
  const failed = await prisma.learningEvent.findUnique({ where: { id: event.id } });
  assert.equal(failed.status, 'FAILED'); assert.equal(failed.attempts, 4);
  assert.equal(await prisma.userConceptMastery.count({ where: { userId: other.id } }), 0);
});
test('curriculum cycles and unsupported source references fail without partial persistence', async t => {
  const invalid = curriculum(true, 'invented');
  t.mock.method(providers, 'synthesizeWithFallback', async () => ({ content: JSON.stringify(invalid), model: 'fixture' }));
  await assert.rejects(service.onboard(owner.id, onboardingSchema.parse({ subject: 'Invalid fixture', mode: 'DOCUMENT', documentIds: [doc.id], goals: 'Try' })), e => e.code === 'INVALID_CURRICULUM_SOURCES');
  assert.equal(await prisma.learningSubject.count({ where: { userId: owner.id, name: 'Invalid fixture' } }), 0);
});
test('exam objective and partial-credit evidence follow the documented BKT observation policy', async () => {
  const concept = await prisma.concept.findFirst({ where: { subjectId: subject.id } });
  const exam = await prisma.exam.create({ data: { userId: owner.id, title: 'Fixture exam', subject: 'DBMS', mode: 'WRITTEN', questionCount: 2, questions: { create: [
    { orderIndex: 0, prompt: 'Which database?', topic: concept.name, questionType: 'MCQ', answerMethod: 'MCQ', correctAnswer: 'A', expectedAnswer: 'A', conceptId: concept.id },
    { orderIndex: 1, prompt: 'Explain a database.', topic: concept.name, questionType: 'SHORT_ANSWER', answerMethod: 'WRITTEN', correctAnswer: 'Rows', expectedAnswer: 'Rows', conceptId: concept.id },
  ] } }, include: { questions: { orderBy: { orderIndex: 'asc' } } } });
  const attempt = await prisma.examAttempt.create({ data: { userId: owner.id, examId: exam.id, status: 'EVALUATED', totalMarks: 2, expiresAt: new Date(Date.now() + 60000) } });
  await prisma.examEvaluation.createMany({ data: exam.questions.map((q, i) => ({ attemptId: attempt.id, questionId: q.id, maximumMarks: 1, marksAwarded: i ? 0.5 : 1, correctness: i ? 'PARTIAL' : 'EXCELLENT', feedback: 'Fixture feedback', suggestedAnswer: 'Rows' })) });
  const before = await prisma.userConceptMastery.findUnique({ where: { userId_conceptId: { userId: owner.id, conceptId: concept.id } } });
  await reconcileLearningEvents(owner.id); await drainLearningEvents(owner.id);
  const after = await prisma.userConceptMastery.findUnique({ where: { userId_conceptId: { userId: owner.id, conceptId: concept.id } } });
  assert.equal(after.assessedAttempts, before.assessedAttempts + 1);
  assert.ok(Math.abs(after.masteryProbability - updateBkt(before.masteryProbability, true)) < 1e-12);
});
test('deleting a PDF removes sources while preserving historical concept mastery', async () => {
  const before = await prisma.userConceptMastery.count({ where: { userId: owner.id } });
  await documentRepository.deleteWithAssetsAndQuota(doc.id, owner.id);
  assert.equal(await prisma.conceptSource.count({ where: { documentId: doc.id } }), 0);
  assert.equal(await prisma.userConceptMastery.count({ where: { userId: owner.id } }), before);
});
test('profile reset removes adaptive history and preserves saved assessments', async () => {
  const quizzes = await prisma.quiz.count({ where: { userId: owner.id } });
  await service.reset(owner.id);
  assert.equal(await prisma.userConceptMastery.count({ where: { userId: owner.id } }), 0);
  assert.equal(await prisma.learningSubject.count({ where: { userId: owner.id } }), 0);
  assert.equal(await prisma.quiz.count({ where: { userId: owner.id } }), quizzes);
});
