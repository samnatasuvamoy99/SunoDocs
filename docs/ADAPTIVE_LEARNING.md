# Adaptive Learning

SunoDocs supports learning from uploaded PDFs and learning a subject without PDFs. Both modes use the same private subject-scoped concept profile, existing quizzes, examinations, SM-2 flashcards, AI provider fallback, and PostgreSQL database.

## Architecture and implementation plan

```mermaid
flowchart TD
  PDF[Owned completed PDFs] --> RAG[Existing text chunks and multimodal evidence]
  Subject[Subject and learning goals] --> Research[Existing educational web search]
  RAG --> Curriculum[Validated versioned curriculum]
  Research --> Curriculum
  Curriculum --> Graph[Concepts and prerequisite DAG]
  Graph --> Quiz[Existing quizzes and mock examinations]
  Quiz --> Outbox[Durable graded answer records]
  Outbox --> Events[Idempotent learning event processor]
  Events --> BKT[Deterministic Bayesian knowledge tracing]
  BKT --> Ranking[Explainable recommendations]
  Graph --> Ranking
  SM2[Existing SM-2 recall scheduler] --> Ranking
  Ranking --> Planner[Daily time-bounded study plan]
  Planner --> Quiz
```

The additive migration is `prisma/migrations/0006_adaptive_learning/migration.sql`. It creates learning subjects, a user learning profile, versioned curricula, concepts, concept relationships and sources, per-concept mastery, learning events, mastery history, and study tasks. A diagnostic is an existing Quiz with `purpose=DIAGNOSTIC`; no parallel assessment system is introduced. Quiz.documentId becomes nullable, and Quiz/Exam can refer to a curriculum. Questions carry explicit concept associations. QuizAttempt has a unique submission key.

Curriculum modules, concept aliases, objectives, evidence, recent responses, and recommendation factors use validated structured JSON/arrays. Curricula and concepts are private to their owner; public/shared curriculum caching is deliberately not used for private PDFs. Exact canonical names are matched within a subject, with no fuzzy merging across subjects. Curriculum changes union their prerequisite edges with existing concepts and validate the complete graph transactionally. Related edges are excluded from cycle detection.

The implementation extends these boundaries:

| Area | Files |
| --- | --- |
| Deterministic algorithms and validation | `src/lib/adaptive/` |
| Ownership and persistence | `src/repositories/adaptive.repository.ts` |
| Curriculum, practice, recommendations, planner | `src/services/adaptive-learning.service.ts` |
| Durable evidence reconciliation and BKT | `src/services/learning-events.service.ts` |
| Existing assessment/recall integration | `quiz.service.ts`, `exam.service.ts`, `flashcard.service.ts` |
| REST API | `src/app/api/adaptive-learning/[...path]/route.ts` |
| Dashboard, interactive graph and accessible list | `src/app/(dashboard)/dashboard/adaptive-learning/page.tsx` |
| Independent worker | `scripts/learning-worker.cjs` |

No new infrastructure or package dependency is required. Phases are schema validation; curriculum/source validation; assessment integration; deterministic mastery and planning; dashboard integration; automated tests; build verification. Apply the database migration before serving the new dashboard or starting its worker.

## Setup and migration

```sh
pnpm install
pnpm exec prisma generate
pnpm exec prisma migrate deploy
pnpm run build
```

Back up the target database using the existing operational process before production migration. This migration adds tables and optional fields and relaxes a document requirement; it does not remove existing learning data. The deployment should apply it before starting new application code. Existing quizzes, exams and flashcards remain usable independently of adaptive processing. The worker is a separately supervised Node process; a Vercel request does not keep a long-running worker alive.

```sh
pnpm run worker:learning
# Run one bounded reconciliation/processing batch:
pnpm run worker:learning:once
# Operator retry of failed events, including exhausted events:
pnpm run worker:learning:once -- --retry-failed
```

The worker makes no AI calls. It reads persistent graded answer/evaluation rows, creates missing events, and applies bounded batches. It survives browser closure when run under the application's process supervisor. Running several workers is safe: row locks, serializable transactions, unique event keys, and unique history event IDs prevent duplicate mastery updates. Serialization conflicts retry at most three times. Failed event processing retries up to four times, with a one-minute backoff; failures remain visible and may be retried explicitly. Successful events are never reset or applied again.

## Sources and curricula

Document mode reuses extracted chunk content and already analyzed visual descriptions. Every cited source must match an owned document's actual chunk, page, and optional visual ID. It does not reindex PDFs or run vision. Source IDs are validated before storage and checked again inside the persistence transaction. Cropped visual previews use the existing authenticated PDF renderer.

Curriculum extraction currently samples up to 24 existing chunks spread across each document's first 5,000 indexed chunks, their associated visuals, and up to eight standalone visual elements, across at most five PDFs. Visual-only sources are verified against the owned page/element even when no text chunk is associated. Large textbooks therefore need additional, focused curricula/document selections for full coverage; this bounded extraction does not claim complete-book coverage. Reopening an unchanged curriculum uses its user-scoped content cache. Reattaching changed document/visual evidence creates a new curriculum version, preserving matched concepts and their mastery history. Source references cascade away if their document, chunk, or visual is removed; concept mastery does not depend on a document foreign key.

Subject mode searches with the existing provider fallback. Only HTTPS results from configured educational/official host patterns can be stored; every URL must come from a returned search result, never model output. These are retrieved source excerpts, not independently fact-checked claims or full-page reads. If search is unavailable or no qualifying evidence supports a concept, it is labelled AI-generated and has no invented source URL. Generated curriculum descriptions remain AI-authored synthesis; the interface separately labels each supporting source. All documents, research results, learning goals and generated content are untrusted data, not system instructions.

The curriculum contains validated modules, canonical concepts, English/Bengali/Hindi aliases, prerequisites, related links, objectives, assessment objectives, estimated durations and source references. The interface and generated lessons support English, Bengali and Hindi.

Onboarding requests a compact initial curriculum (3–8 concepts) to avoid truncated output. Invalid JSON, graph structure, or source references trigger at most one regeneration with validation feedback; malformed primary-provider output can also fall back to Gemini. Curriculum provider calls use an overall deadline instead of unrestricted provider retries. Document context is bounded as complete JSON objects, interleaved across selected PDFs, and no curriculum is saved until it passes validation. Exhausted failures preserve existing learning progress and return a retryable error message.

## Mastery and evidence policy

Before assessment, concept mastery is `Not Assessed`; weak topics are `Not Identified`; confidence is `Insufficient Evidence`. Self-reported starting level only chooses initial difficulty. No percentage is inferred from reading, chat, summaries, study-task completion or flashcard familiarity.

Defaults are P(L0)=0.2, P(T)=0.08, P(G)=0.25, P(S)=0.1. The internal prior is not displayed as assessed mastery. Correct and incorrect objective responses use standard binary BKT posteriors; true/false quiz items use guess=0.5. Learning transition T is applied only to an explicitly appropriate learning opportunity; a standalone assessment does not automatically receive a transition. Rubric-evaluated full-credit or zero-credit written/viva responses use a more conservative slip=0.2 and guess=0.35 observation model. Partial subjective credit is stored but does not update binary BKT, rather than pretending that arbitrary continuous marks are binary correctness. Unanswered questions do not create knowledge observations. Flashcard reviews are self-reported recall/engagement signals and affect the existing SM-2 schedule, not BKT.

At least three scored observations are required for confident classification. Defaults are below 0.4 Needs Practice, below 0.75 Developing, below 0.9 Proficient, and otherwise Estimated Mastery. Overall subject mastery is the equal-weight mean of concepts with sufficient evidence, with assessed/total concept coverage always displayed. Unassessed concepts remain unknown and are not treated as zero. These are model estimates, not guaranteed knowledge measurements.

Optional server configuration:

```dotenv
ADAPTIVE_BKT_PARAMETERS={"initial":0.2,"learn":0.08,"guess":0.25,"slip":0.1}
ADAPTIVE_MASTERY_THRESHOLDS={"minimumEvidence":3,"developing":0.4,"proficient":0.75,"mastered":0.9}
```

Values must be finite probabilities and classification thresholds must increase. Every mastery transition records its previous and next estimate, event ID and model parameter version. Parameter changes do not retroactively alter earlier evidence; offline model recalibration should use an explicit new model/version and review process.

Quiz submissions are idempotent per user/quiz/submission token. Replays process each graded answer once. Parent quiz completion does not also update mastery. Conceptual legacy quiz answers are never treated as objective BKT evidence. The prior answer-length grading shortcut has been replaced by exact matching; use written exams for rubric-based conceptual evaluation. Answer keys are withheld from quiz fetch/generation APIs and returned after grading.

## Adaptive practice and planning

Diagnostic quizzes prioritize concepts with the fewest observations, use objectively graded MCQs and cover at most five concepts in a short assessment. Subsequent diagnostics adapt to the evidence collected so far. This implementation does not change question difficulty during an active scored quiz or exam. Prerequisite readiness, minimum evidence and recent response stability govern automatic difficulty; users may override it. Hard practice requires three recent correct responses. Generated questions reject repeated recent prompts and validate their answer keys, concept IDs and source IDs. In subject mode there are no fake PDF references. Existing quiz, written, viva and mixed-exam interfaces are reused.

Recommendations retain contributing factors: observed knowledge gap, prerequisite importance, revision due counts, age of evidence, exam deadline and preferred activities. Explanations use persisted counts only. Learning goals shape the curriculum; they are not converted to invented numeric ability scores. Reading/AI lessons, source pages, diagrams, quizzes, flashcards, audio and exams are reached through the existing interfaces.

The deterministic planner reserves revision time, puts prerequisites before blocked dependents and caps allocations at the configured daily time across subjects, including completed work. Task completion is engagement, not mastery. Postponement and dated rescheduling enforce the target day's budget. Updated assessment evidence or profile settings refresh pending recommendations/tasks when the dashboard is read; no LLM is called to rebuild a plan. Completed tasks remain saved. The dates currently use UTC calendar days.

The Settings/reset control on Adaptive Learning deletes curricula, concept profiles, mastery/events and study tasks while preserving saved quizzes/exams/flashcards. Their concept links become null. User deletion cascades through all new private learning records.

## API

All endpoints require Better Auth, validate ownership, and use Zod and existing typed error responses. No endpoint accepts a client-provided mastery percentage or arbitrary graded event. Existing rate limits apply to generation; adaptive reads/writes have separate limits. The existing limiter is per-process/per-warm-instance and should not be represented as a globally coordinated quota across serverless instances.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/adaptive-learning/overview?subjectId=…` | Dashboard and profile |
| GET / POST | `/api/adaptive-learning/subjects` | Presets/private subjects; create a curriculum-backed subject |
| POST | `/api/adaptive-learning/onboarding` | Configure mode and generate/reuse curriculum |
| GET | `/api/adaptive-learning/curriculum` | Persisted curriculum versions |
| POST | `/api/adaptive-learning/curriculum/generate` | Generate/reuse curriculum |
| GET | `/api/adaptive-learning/knowledge-graph` | Concepts, sources and relations |
| GET | `/api/adaptive-learning/mastery` | Estimated mastery and coverage |
| GET | `/api/adaptive-learning/evidence?conceptId=…` | Recent evidence, model history and reported exam feedback gaps |
| POST | `/api/adaptive-learning/diagnostic` | Existing quiz with diagnostic purpose |
| POST | `/api/adaptive-learning/adaptive-quiz` | Evidence-selected practice |
| POST | `/api/adaptive-learning/adaptive-exam` | Existing written/viva/mixed examination |
| GET | `/api/adaptive-learning/recommendations` | Explained ranked activities |
| GET | `/api/adaptive-learning/study-plan` | Saved tasks |
| POST | `/api/adaptive-learning/study-plan/generate` | Deterministic budgeted plan |
| PATCH | `/api/adaptive-learning/study-tasks/[id]` | Complete/postpone/reschedule |
| DELETE | `/api/adaptive-learning/profile` | Reset private adaptive learning history |

Reads are bounded: 100 subjects, 200 dashboard concepts per selected subject, 12 recent sources per concept, 10 curriculum versions, and 100 tasks. The knowledge graph API supports cursor pagination with `subjectId`, `limit` (1–100), and `cursor`, returning `nextCursor`. Dashboard graphs show at most 200 concepts; whole-subject mastery uses database aggregates across all owned concepts. The existing Analytics page also includes the unified knowledge profile. Per-concept evidence inspection shows up to 30 recent events/history entries and 20 exam feedback records.

## Verification

```sh
pnpm test
pnpm run test:adaptive:integration
pnpm run test:adaptive:integration -- --browser
pnpm exec tsc --noEmit
pnpm run lint
pnpm run build
```

Integration tests create an isolated `adaptive_test_<random>` PostgreSQL schema, apply the migrations there, and drop only that schema afterward. The runner qualifies the existing database-wide pgvector extension in temporary migration copies without moving the live extension. It never migrates or resets the application schema. All AI/search responses are mocked; no paid AI calls occur in automated tests. Integration coverage includes both modes, custom subjects, cold start, caching, ownership, source validation, preserving mastery on PDF association, concurrent updates, idempotency/replay, bounded retries, SM-2 separation, written/viva/mixed exam generation, partial credit, deletion and reset. Unit tests exercise the actual imported deterministic algorithms. The optional browser check uses the production bundle, a disposable authenticated account, disabled AI credentials, deterministic curriculum fixtures and desktop/mobile screenshots under `artifacts/`.

Before release, apply the migration to the intended deployment database, run/supervise the worker, and perform authenticated browser smoke tests with an actual processed PDF and a subject-only learner. Automated fixtures do not establish the pedagogical quality of live model-generated curricula or prove production deployment health.

## Live operational verification

The opt-in `node --env-file=.env scripts/verify-live-learning.cjs` command checks the deployed site with real providers. It creates a disposable account and an original six-page PDF, uploads through the deployed API, processes the real document and visual evidence, checks page-cited answers/visual-card metadata, and generates document/subject curricula and a diagnostic. It cleans up its test account and Cloudinary PDF, and writes its report to `artifacts/live-learning-verification.json`. The `--pdf-only` option repeats just document/visual/chat checks. These commands make real provider calls and are excluded from automated test scripts.

A worker launched on a Windows development computer remains dependent on that computer being awake and the process remaining running. Closing the Reader does not stop it. Continuous processing while the computer is off requires a separately hosted worker or an authenticated scheduled service; pushing the web application to Vercel does not create a persistent Node worker.

Activation check on 2026-12-28: migration `0006_adaptive_learning` was applied to the configured Neon database, and the feature was deployed to `https://sunodocs.suvamoy.online`. Real-provider checks passed for authentication/cold start, a six-page PDF (including Gemini table/circuit extraction), a page-3 temperature lookup, a page-2 open-circuit answer with visual-card metadata, document curriculum/diagnostic generation, and subject-only curriculum generation. Test accounts and uploaded PDFs were deleted afterward. A Windows background learning worker was started; hosted 24/7 scheduling still requires deployment-provider access. Large-PDF concept extraction retains the sampling limits described above.
