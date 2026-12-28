import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { serializable } from "@/repositories/adaptive.repository";
import { binaryExamObservation, updateBkt } from "@/lib/adaptive/core";
import { learningModelConfig } from "@/lib/adaptive/config";

const MAX_ATTEMPTS = 4;
// Prisma qualifies ORM queries, but raw SQL must explicitly use the configured
// namespace too (important for isolated tests and non-public deployments).
const namespace = new URL(process.env.DATABASE_URL || "postgresql://localhost/app").searchParams.get("schema") || "public";
const table = (name: string) => Prisma.raw(`"${namespace.replace(/"/g, '""')}"."${name}"`);
/** Durable source rows are the outbox. This sweep recovers even if enqueue failed
 * after a successful quiz/exam transaction or the web request was terminated. */
export async function reconcileLearningEvents(userId?: string, limit = 100) {
  const userFilter = userId ? Prisma.sql`AND a."userId" = ${userId}` : Prisma.empty;
  const answers = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT r.id FROM ${table("QuizAnswer")} r JOIN ${table("QuizAttempt")} a ON a.id=r."attemptId"
    JOIN ${table("QuizQuestion")} q ON q.id=r."questionId"
    WHERE q."conceptId" IS NOT NULL AND a."completedAt" IS NOT NULL ${userFilter}
    AND NOT EXISTS (SELECT 1 FROM ${table("LearningEvent")} e WHERE e."idempotencyKey"='quiz:'||r.id)
    ORDER BY r."createdAt", r.id LIMIT ${limit}`);
  const completedQuizzes = new Set<string>();
  for (const row of answers) {
    const answer = await prisma.quizAnswer.findUnique({ where: { id: row.id }, include: { question: true, attempt: true } });
    if (!answer?.question.conceptId) continue;
    await enqueueVerifiedEvent({ userId: answer.attempt.userId, conceptId: answer.question.conceptId, key: `quiz:${answer.id}`,
      activityId: answer.id, type: "QUIZ_ANSWER_GRADED", evidence: { correct: answer.question.questionType === "CONCEPTUAL" ? null : answer.isCorrect,
        quality: "OBJECTIVE", format: answer.question.questionType, difficulty: "quiz", opportunity: false, attempted: Boolean(answer.selectedAnswer.trim()) } });
    if (!completedQuizzes.has(answer.attempt.id)) {
      completedQuizzes.add(answer.attempt.id);
      const quiz = await prisma.quiz.findUnique({ where: { id: answer.question.quizId }, select: { purpose: true } });
      await enqueueVerifiedEvent({ userId: answer.attempt.userId, conceptId: null, key: `quiz-completed:${answer.attempt.id}`,
        activityId: answer.attempt.id, type: quiz?.purpose === "DIAGNOSTIC" ? "DIAGNOSTIC_COMPLETED" : "QUIZ_COMPLETED", evidence: { correct: null, quality: "ENGAGEMENT" } });
    }
  }
  const evaluations = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT r.id FROM ${table("ExamEvaluation")} r JOIN ${table("ExamAttempt")} a ON a.id=r."attemptId"
    JOIN ${table("ExamQuestion")} q ON q.id=r."questionId"
    WHERE q."conceptId" IS NOT NULL AND a.status='EVALUATED' ${userFilter}
    AND NOT EXISTS (SELECT 1 FROM ${table("LearningEvent")} e WHERE e."idempotencyKey"='exam:'||r.id)
    ORDER BY r."evaluatedAt", r.id LIMIT ${limit}`);
  const completedExams = new Set<string>();
  for (const row of evaluations) {
    const evaluation = await prisma.examEvaluation.findUnique({ where: { id: row.id }, include: { question: true, attempt: true } });
    if (!evaluation?.question.conceptId) continue;
    const q = evaluation.question;
    await enqueueVerifiedEvent({ userId: evaluation.attempt.userId, conceptId: q.conceptId!, key: `exam:${evaluation.id}`,
      activityId: evaluation.id, type: q.answerMethod === "AUDIO" ? "VIVA_EVALUATED" : "EXAM_ANSWER_GRADED",
      evidence: { correct: evaluation.correctness === "UNANSWERED" ? null : binaryExamObservation(evaluation.marksAwarded, evaluation.maximumMarks, q.answerMethod === "MCQ"),
        quality: q.answerMethod === "MCQ" ? "OBJECTIVE" : "RUBRIC", difficulty: q.difficulty,
        marks: evaluation.marksAwarded, maximum: evaluation.maximumMarks, opportunity: false } });
    if (!completedExams.has(evaluation.attempt.id)) {
      completedExams.add(evaluation.attempt.id);
      await enqueueVerifiedEvent({ userId: evaluation.attempt.userId, conceptId: null, key: `exam-completed:${evaluation.attempt.id}`,
        activityId: evaluation.attempt.id, type: "EXAM_EVALUATED", evidence: { correct: null, quality: "ENGAGEMENT" } });
    }
  }
  // SM-2 reviews remain engagement/recall evidence and never increment BKT.
  const reviews = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT r.id FROM ${table("FlashcardReview")} r JOIN ${table("Flashcard")} a ON a.id=r."flashcardId"
    WHERE TRUE ${userFilter}
    AND NOT EXISTS (SELECT 1 FROM ${table("LearningEvent")} e WHERE e."idempotencyKey"='flashcard:'||r.id)
    ORDER BY r."reviewedAt", r.id LIMIT ${limit}`);
  for (const row of reviews) {
    const review = await prisma.flashcardReview.findUnique({ where: { id: row.id }, include: { flashcard: true } });
    if (!review) continue;
    await enqueueVerifiedEvent({ userId: review.flashcard.userId, conceptId: null, key: `flashcard:${review.id}`,
      activityId: review.id, type: "FLASHCARD_REVIEWED", evidence: { correct: null, quality: "SELF_REPORTED", qualityScore: review.quality, opportunity: false } });
  }
  return answers.length + evaluations.length + reviews.length;
}

// Internal-only; no endpoint accepts arbitrary event payloads or mastery values.
async function enqueueVerifiedEvent(input: {
  userId: string; conceptId: string | null; key: string; activityId: string; type: string; evidence: Prisma.InputJsonObject;
}) {
  if (input.conceptId && !await prisma.concept.findFirst({ where: { id: input.conceptId, subject: { userId: input.userId } }, select: { id: true } })) return;
  await prisma.learningEvent.upsert({ where: { idempotencyKey: input.key }, update: {},
    create: { userId: input.userId, conceptId: input.conceptId, idempotencyKey: input.key, activityId: input.activityId, type: input.type, evidence: input.evidence } });
}

export async function processLearningEvent(id: string) {
  try {
    return await serializable(async tx => {
      // Row lock + Serializable retry protects duplicate and concurrent processing.
      await tx.$queryRaw`SELECT id FROM ${table("LearningEvent")} WHERE id=${id} FOR UPDATE`;
      const event = await tx.learningEvent.findUnique({ where: { id } });
      if (!event || event.status === "PROCESSED" || event.attempts >= MAX_ATTEMPTS || event.nextAttemptAt > new Date()) return false;
      const evidence = event.evidence as { correct?: unknown; quality?: string; format?: string; opportunity?: boolean; attempted?: boolean };
      if (event.conceptId && typeof evidence.correct === "boolean" && evidence.attempted !== false) {
        const concept = await tx.concept.findFirst({ where: { id: event.conceptId, subject: { userId: event.userId } } });
        if (!concept) throw new Error("Event ownership mismatch");
        const old = await tx.userConceptMastery.upsert({ where: { userId_conceptId: { userId: event.userId, conceptId: concept.id } },
          create: { userId: event.userId, conceptId: concept.id, masteryProbability: learningModelConfig().bkt.initial }, update: {} });
        const config = learningModelConfig();
        const params = evidence.quality === "RUBRIC" ? { ...config.bkt, guess: 0.35, slip: 0.2 }
          : evidence.format === "TRUE_FALSE" ? { ...config.bkt, guess: 0.5 } : config.bkt;
        const modelVersion = `bkt-v1:${params.initial},${params.learn},${params.guess},${params.slip}`;
        const updated = updateBkt(old.masteryProbability, evidence.correct, evidence.opportunity === true, params);
        const recent = Array.isArray(old.recentResults) ? old.recentResults : [];
        await tx.userConceptMastery.update({ where: { id: old.id }, data: { masteryProbability: updated,
          assessedAttempts: { increment: 1 }, correctAttempts: { increment: Number(evidence.correct) },
          lastAssessedAt: new Date(), masteryModelVersion: modelVersion, evidenceQuality: evidence.quality ?? "OBJECTIVE",
          recentResults: [...recent.slice(-9), evidence.correct] } });
        await tx.masteryHistory.create({ data: { masteryId: old.id, eventId: event.id,
          previousProbability: old.masteryProbability, updatedProbability: updated, modelVersion } });
      }
      await tx.learningEvent.update({ where: { id }, data: { status: "PROCESSED", processedAt: new Date(), attempts: { increment: 1 }, lastError: null } });
      return true;
    });
  } catch {
    await prisma.learningEvent.updateMany({ where: { id, status: { not: "PROCESSED" }, attempts: { lt: MAX_ATTEMPTS } }, data: {
      status: "FAILED", attempts: { increment: 1 }, lastError: "Processing failed; retry using persisted assessment evidence.",
      nextAttemptAt: new Date(Date.now() + 60000),
    } });
    return false;
  }
}

export async function drainLearningEvents(userId?: string, limit = 100) {
  const events = await prisma.learningEvent.findMany({ where: { ...(userId ? { userId } : {}),
    status: { in: ["PENDING", "FAILED"] }, attempts: { lt: MAX_ATTEMPTS }, nextAttemptAt: { lte: new Date() } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: limit, select: { id: true } });
  let processed = 0;
  for (const event of events) processed += Number(await processLearningEvent(event.id));
  return processed;
}

/** Failures never fail the original quiz, exam, or flashcard operation. */
export async function refreshLearningEvidence(userId: string) {
  try { await reconcileLearningEvents(userId, 50); await drainLearningEvents(userId, 100); }
  catch { console.warn("[ADAPTIVE_EVENTS] Deferred; durable source rows will be retried by worker."); }
}
