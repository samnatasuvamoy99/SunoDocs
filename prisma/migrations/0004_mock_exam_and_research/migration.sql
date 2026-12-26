-- Migration 0004: AI Mock Exam & Exam Preparation Studio + AI Web Research Assistant
-- Purely additive; preserves all existing tables and user data.

DO $$ BEGIN CREATE TYPE "ExamMode" AS ENUM ('WRITTEN', 'AUDIO_VIVA', 'MIXED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ExamQuestionType" AS ENUM ('MCQ', 'TRUE_FALSE', 'SHORT_ANSWER', 'LONG_ANSWER', 'CONCEPTUAL', 'NUMERICAL', 'APPLICATION', 'SCENARIO'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ExamAnswerMethod" AS ENUM ('MCQ', 'WRITTEN', 'AUDIO'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ExamAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'EVALUATED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "QuestionVisitStatus" AS ENUM ('NOT_VISITED', 'NOT_ANSWERED', 'ANSWERED', 'MARKED_FOR_REVIEW', 'ANSWERED_AND_MARKED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CorrectnessGrade" AS ENUM ('EXCELLENT', 'GOOD', 'PARTIAL', 'INCORRECT', 'UNANSWERED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ResearchMode" AS ENUM ('QUICK', 'DEEP', 'COMPARE', 'BEGINNER', 'WITH_DOCUMENTS'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "Exam" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "subject" TEXT NOT NULL DEFAULT 'General',
  "chapterTopic" TEXT,
  "mode" "ExamMode" NOT NULL DEFAULT 'WRITTEN',
  "difficulty" "QuizDifficulty" NOT NULL DEFAULT 'MEDIUM',
  "language" "SupportedLanguage" NOT NULL DEFAULT 'EN_IN',
  "durationMinutes" INTEGER NOT NULL DEFAULT 30,
  "totalMarks" DOUBLE PRECISION NOT NULL DEFAULT 20,
  "negativeMarking" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "questionCount" INTEGER NOT NULL,
  "preserveTechTerms" BOOLEAN NOT NULL DEFAULT true,
  "includeExternal" BOOLEAN NOT NULL DEFAULT false,
  "documentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "weakAreasSource" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Exam_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Exam_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Exam_userId_createdAt_idx" ON "Exam"("userId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS "ExamQuestion" (
  "id" TEXT NOT NULL,
  "examId" TEXT NOT NULL,
  "orderIndex" INTEGER NOT NULL,
  "questionType" "ExamQuestionType" NOT NULL DEFAULT 'MCQ',
  "answerMethod" "ExamAnswerMethod" NOT NULL DEFAULT 'MCQ',
  "prompt" TEXT NOT NULL,
  "topic" TEXT NOT NULL DEFAULT 'General',
  "difficulty" "QuizDifficulty" NOT NULL DEFAULT 'MEDIUM',
  "marks" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "options" JSONB NOT NULL DEFAULT '[]',
  "correctAnswer" TEXT NOT NULL,
  "expectedAnswer" TEXT NOT NULL,
  "markingRubric" JSONB NOT NULL DEFAULT '[]',
  "sourceDocumentId" TEXT,
  "sourcePage" INTEGER,
  "sourceChunkId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExamQuestion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExamQuestion_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExamQuestion_examId_orderIndex_key" ON "ExamQuestion"("examId", "orderIndex");
CREATE INDEX IF NOT EXISTS "ExamQuestion_examId_idx" ON "ExamQuestion"("examId");

CREATE TABLE IF NOT EXISTS "ExamSource" (
  "id" TEXT NOT NULL,
  "examId" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "pageNumber" INTEGER NOT NULL,
  "chunkId" TEXT,
  CONSTRAINT "ExamSource_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExamSource_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExamSource_examId_documentId_pageNumber_key" ON "ExamSource"("examId", "documentId", "pageNumber");
CREATE INDEX IF NOT EXISTS "ExamSource_examId_idx" ON "ExamSource"("examId");

CREATE TABLE IF NOT EXISTS "ExamAttempt" (
  "id" TEXT NOT NULL,
  "examId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" "ExamAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "evaluatedAt" TIMESTAMP(3),
  "timeTakenSeconds" INTEGER NOT NULL DEFAULT 0,
  "marksObtained" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "totalMarks" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "percentage" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "correctCount" INTEGER NOT NULL DEFAULT 0,
  "incorrectCount" INTEGER NOT NULL DEFAULT 0,
  "unansweredCount" INTEGER NOT NULL DEFAULT 0,
  "improvementNotes" JSONB,
  "idempotencyKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExamAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExamAttempt_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ExamAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExamAttempt_idempotencyKey_key" ON "ExamAttempt"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "ExamAttempt_userId_startedAt_idx" ON "ExamAttempt"("userId", "startedAt" DESC);
CREATE INDEX IF NOT EXISTS "ExamAttempt_examId_idx" ON "ExamAttempt"("examId");

CREATE TABLE IF NOT EXISTS "ExamAnswer" (
  "id" TEXT NOT NULL,
  "attemptId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "selectedOption" TEXT,
  "writtenAnswer" TEXT,
  "audioTranscript" TEXT,
  "audioProvider" TEXT,
  "ttsProvider" TEXT,
  "visitStatus" "QuestionVisitStatus" NOT NULL DEFAULT 'NOT_VISITED',
  "isConfirmed" BOOLEAN NOT NULL DEFAULT false,
  "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExamAnswer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExamAnswer_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ExamAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ExamQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExamAnswer_attemptId_questionId_key" ON "ExamAnswer"("attemptId", "questionId");
CREATE INDEX IF NOT EXISTS "ExamAnswer_attemptId_idx" ON "ExamAnswer"("attemptId");

CREATE TABLE IF NOT EXISTS "ExamEvaluation" (
  "id" TEXT NOT NULL,
  "attemptId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "marksAwarded" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "maximumMarks" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "correctness" "CorrectnessGrade" NOT NULL DEFAULT 'UNANSWERED',
  "feedback" TEXT NOT NULL,
  "missingConcepts" JSONB NOT NULL DEFAULT '[]',
  "suggestedAnswer" TEXT NOT NULL,
  "rubricBreakdown" JSONB,
  "evaluatedBy" TEXT NOT NULL DEFAULT 'server',
  "evaluatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExamEvaluation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExamEvaluation_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ExamEvaluation_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ExamQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExamEvaluation_attemptId_questionId_key" ON "ExamEvaluation"("attemptId", "questionId");
CREATE INDEX IF NOT EXISTS "ExamEvaluation_attemptId_idx" ON "ExamEvaluation"("attemptId");

CREATE TABLE IF NOT EXISTS "ResearchSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "query" TEXT NOT NULL,
  "mode" "ResearchMode" NOT NULL DEFAULT 'QUICK',
  "language" "SupportedLanguage" NOT NULL DEFAULT 'EN_IN',
  "documentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "searchProvider" TEXT,
  "llmProvider" TEXT,
  "summaryJson" JSONB,
  "isSaved" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ResearchSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ResearchSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ResearchSession_userId_updatedAt_idx" ON "ResearchSession"("userId", "updatedAt" DESC);

CREATE TABLE IF NOT EXISTS "ResearchMessage" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "role" "MessageRole" NOT NULL,
  "content" TEXT NOT NULL,
  "sources" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResearchMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ResearchMessage_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ResearchSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ResearchMessage_sessionId_createdAt_idx" ON "ResearchMessage"("sessionId", "createdAt");

CREATE TABLE IF NOT EXISTS "ResearchSource" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "sourceKind" TEXT NOT NULL DEFAULT 'WEB',
  "title" TEXT NOT NULL,
  "url" TEXT,
  "websiteName" TEXT,
  "snippet" TEXT NOT NULL,
  "publishedAt" TEXT,
  "qualityType" TEXT NOT NULL DEFAULT 'Educational resource',
  "documentId" TEXT,
  "pageNumber" INTEGER,
  "wasFullPageRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResearchSource_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ResearchSource_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ResearchSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ResearchSource_sessionId_idx" ON "ResearchSource"("sessionId");

CREATE TABLE IF NOT EXISTS "SavedResearch" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "customTitle" TEXT,
  "notes" TEXT,
  "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SavedResearch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SavedResearch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SavedResearch_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ResearchSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SavedResearch_sessionId_key" ON "SavedResearch"("sessionId");
CREATE INDEX IF NOT EXISTS "SavedResearch_userId_savedAt_idx" ON "SavedResearch"("userId", "savedAt" DESC);

CREATE TABLE IF NOT EXISTS "ResearchBookmark" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResearchBookmark_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ResearchBookmark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ResearchBookmark_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "ResearchSource"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ResearchBookmark_userId_sourceId_key" ON "ResearchBookmark"("userId", "sourceId");
CREATE INDEX IF NOT EXISTS "ResearchBookmark_userId_createdAt_idx" ON "ResearchBookmark"("userId", "createdAt" DESC);
