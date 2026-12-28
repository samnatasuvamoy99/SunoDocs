-- AlterTable
ALTER TABLE "Quiz" ADD COLUMN     "curriculumId" TEXT,
ADD COLUMN     "purpose" TEXT NOT NULL DEFAULT 'PRACTICE',
ALTER COLUMN "documentId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "QuizQuestion" ADD COLUMN     "conceptId" TEXT,
ADD COLUMN     "provenance" JSONB;

-- AlterTable
ALTER TABLE "QuizAttempt" ADD COLUMN     "submissionKey" TEXT;

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "curriculumId" TEXT;

-- AlterTable
ALTER TABLE "ExamQuestion" ADD COLUMN     "conceptId" TEXT;

-- CreateTable
CREATE TABLE "LearningSubject" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "canonicalName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearningSubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserLearningProfile" (
    "userId" TEXT NOT NULL,
    "activeSubjectId" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'SUBJECT',
    "level" TEXT NOT NULL DEFAULT 'NOT_SURE',
    "goals" TEXT NOT NULL DEFAULT '',
    "dailyMinutes" INTEGER NOT NULL DEFAULT 30,
    "language" TEXT NOT NULL DEFAULT 'en-IN',
    "examDate" TIMESTAMP(3),
    "activities" TEXT[] DEFAULT ARRAY['LEARN', 'QUIZ', 'REVISION']::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserLearningProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Curriculum" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "cacheKey" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "modules" JSONB NOT NULL,
    "modelUsed" TEXT,
    "generationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Curriculum_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Concept" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "canonicalName" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "objectives" TEXT[],
    "assessmentObjectives" TEXT[],
    "aliases" JSONB NOT NULL DEFAULT '{}',
    "module" TEXT NOT NULL,
    "difficulty" "QuizDifficulty" NOT NULL DEFAULT 'EASY',
    "estimatedMinutes" INTEGER NOT NULL DEFAULT 15,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Concept_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConceptRelationship" (
    "id" TEXT NOT NULL,
    "conceptId" TEXT NOT NULL,
    "prerequisiteId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'PREREQUISITE',

    CONSTRAINT "ConceptRelationship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConceptSource" (
    "id" TEXT NOT NULL,
    "conceptId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "documentId" TEXT,
    "chunkId" TEXT,
    "visualElementId" TEXT,
    "pageNumber" INTEGER,
    "url" TEXT,
    "title" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConceptSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserConceptMastery" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "conceptId" TEXT NOT NULL,
    "masteryProbability" DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    "assessedAttempts" INTEGER NOT NULL DEFAULT 0,
    "correctAttempts" INTEGER NOT NULL DEFAULT 0,
    "lastAssessedAt" TIMESTAMP(3),
    "lastUpdatedAt" TIMESTAMP(3) NOT NULL,
    "masteryModelVersion" TEXT NOT NULL DEFAULT 'bkt-v1',
    "recentResults" JSONB NOT NULL DEFAULT '[]',
    "evidenceQuality" TEXT NOT NULL DEFAULT 'INSUFFICIENT',

    CONSTRAINT "UserConceptMastery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "conceptId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "evidence" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "LearningEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasteryHistory" (
    "id" TEXT NOT NULL,
    "masteryId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "previousProbability" DOUBLE PRECISION NOT NULL,
    "updatedProbability" DOUBLE PRECISION NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MasteryHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudyTask" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "conceptId" TEXT,
    "day" DATE NOT NULL,
    "activity" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "factors" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "href" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudyTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LearningSubject_userId_canonicalName_key" ON "LearningSubject"("userId", "canonicalName");

-- CreateIndex
CREATE UNIQUE INDEX "Curriculum_cacheKey_key" ON "Curriculum"("cacheKey");

-- CreateIndex
CREATE UNIQUE INDEX "Curriculum_subjectId_version_key" ON "Curriculum"("subjectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "Concept_subjectId_canonicalName_key" ON "Concept"("subjectId", "canonicalName");

-- CreateIndex
CREATE INDEX "ConceptRelationship_prerequisiteId_idx" ON "ConceptRelationship"("prerequisiteId");

-- CreateIndex
CREATE UNIQUE INDEX "ConceptRelationship_conceptId_prerequisiteId_kind_key" ON "ConceptRelationship"("conceptId", "prerequisiteId", "kind");

-- CreateIndex
CREATE INDEX "ConceptSource_documentId_pageNumber_idx" ON "ConceptSource"("documentId", "pageNumber");

-- CreateIndex
CREATE INDEX "ConceptSource_chunkId_idx" ON "ConceptSource"("chunkId");

-- CreateIndex
CREATE INDEX "ConceptSource_visualElementId_idx" ON "ConceptSource"("visualElementId");

-- CreateIndex
CREATE UNIQUE INDEX "ConceptSource_conceptId_key_key" ON "ConceptSource"("conceptId", "key");

-- CreateIndex
CREATE INDEX "UserConceptMastery_userId_lastAssessedAt_idx" ON "UserConceptMastery"("userId", "lastAssessedAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserConceptMastery_userId_conceptId_key" ON "UserConceptMastery"("userId", "conceptId");

-- CreateIndex
CREATE UNIQUE INDEX "LearningEvent_idempotencyKey_key" ON "LearningEvent"("idempotencyKey");

-- CreateIndex
CREATE INDEX "LearningEvent_status_nextAttemptAt_idx" ON "LearningEvent"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "LearningEvent_userId_createdAt_idx" ON "LearningEvent"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MasteryHistory_eventId_key" ON "MasteryHistory"("eventId");

-- CreateIndex
CREATE INDEX "MasteryHistory_masteryId_createdAt_idx" ON "MasteryHistory"("masteryId", "createdAt");

-- CreateIndex
CREATE INDEX "StudyTask_userId_subjectId_day_idx" ON "StudyTask"("userId", "subjectId", "day");

-- CreateIndex
CREATE INDEX "Quiz_curriculumId_idx" ON "Quiz"("curriculumId");

-- CreateIndex
CREATE INDEX "QuizQuestion_conceptId_idx" ON "QuizQuestion"("conceptId");

-- CreateIndex
CREATE UNIQUE INDEX "QuizAttempt_submissionKey_key" ON "QuizAttempt"("submissionKey");

-- CreateIndex
CREATE INDEX "ExamQuestion_conceptId_idx" ON "ExamQuestion"("conceptId");

-- AddForeignKey
ALTER TABLE "LearningSubject" ADD CONSTRAINT "LearningSubject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserLearningProfile" ADD CONSTRAINT "UserLearningProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserLearningProfile" ADD CONSTRAINT "UserLearningProfile_activeSubjectId_fkey" FOREIGN KEY ("activeSubjectId") REFERENCES "LearningSubject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Curriculum" ADD CONSTRAINT "Curriculum_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "LearningSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Concept" ADD CONSTRAINT "Concept_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "LearningSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptRelationship" ADD CONSTRAINT "ConceptRelationship_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptRelationship" ADD CONSTRAINT "ConceptRelationship_prerequisiteId_fkey" FOREIGN KEY ("prerequisiteId") REFERENCES "Concept"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptSource" ADD CONSTRAINT "ConceptSource_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptSource" ADD CONSTRAINT "ConceptSource_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptSource" ADD CONSTRAINT "ConceptSource_chunkId_fkey" FOREIGN KEY ("chunkId") REFERENCES "DocumentChunk"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptSource" ADD CONSTRAINT "ConceptSource_visualElementId_fkey" FOREIGN KEY ("visualElementId") REFERENCES "DocumentVisualElement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserConceptMastery" ADD CONSTRAINT "UserConceptMastery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserConceptMastery" ADD CONSTRAINT "UserConceptMastery_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningEvent" ADD CONSTRAINT "LearningEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningEvent" ADD CONSTRAINT "LearningEvent_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MasteryHistory" ADD CONSTRAINT "MasteryHistory_masteryId_fkey" FOREIGN KEY ("masteryId") REFERENCES "UserConceptMastery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MasteryHistory" ADD CONSTRAINT "MasteryHistory_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "LearningEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyTask" ADD CONSTRAINT "StudyTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyTask" ADD CONSTRAINT "StudyTask_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "LearningSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyTask" ADD CONSTRAINT "StudyTask_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "Curriculum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizQuestion" ADD CONSTRAINT "QuizQuestion_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "Curriculum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Defence in depth for server-validated learning data.
ALTER TABLE "UserConceptMastery" ADD CONSTRAINT "mastery_probability_bounds"
  CHECK ("masteryProbability" >= 0 AND "masteryProbability" <= 1);
ALTER TABLE "UserConceptMastery" ADD CONSTRAINT "mastery_attempt_bounds"
  CHECK ("correctAttempts" >= 0 AND "assessedAttempts" >= "correctAttempts");
ALTER TABLE "UserLearningProfile" ADD CONSTRAINT "learning_daily_minutes_bounds"
  CHECK ("dailyMinutes" BETWEEN 5 AND 480);
ALTER TABLE "ConceptRelationship" ADD CONSTRAINT "valid_concept_edge"
  CHECK ("conceptId" <> "prerequisiteId" AND "kind" IN ('PREREQUISITE', 'RELATED'));
ALTER TABLE "StudyTask" ADD CONSTRAINT "valid_study_task"
  CHECK ("minutes" BETWEEN 5 AND 480 AND "status" IN ('PENDING', 'COMPLETED', 'POSTPONED'));
ALTER TABLE "ConceptSource" ADD CONSTRAINT "valid_concept_provenance" CHECK (
  ("type" = 'DOCUMENT' AND "documentId" IS NOT NULL AND "pageNumber" > 0
    AND ("chunkId" IS NOT NULL OR "visualElementId" IS NOT NULL) AND "url" IS NULL)
  OR ("type" = 'WEB' AND "documentId" IS NULL AND "chunkId" IS NULL AND "visualElementId" IS NULL
    AND "pageNumber" IS NULL AND "url" LIKE 'https://%')
  OR ("type" = 'AI_GENERATED' AND "documentId" IS NULL AND "chunkId" IS NULL AND "visualElementId" IS NULL
    AND "pageNumber" IS NULL AND "url" IS NULL)
);
