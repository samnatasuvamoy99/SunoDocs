import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { onboardingSchema, practiceSchema, SUBJECTS, taskUpdateSchema } from "@/lib/adaptive/schemas";
import { adaptiveLearningService as service } from "@/services/adaptive-learning.service";
import { adaptiveRepository } from "@/repositories/adaptive.repository";
import { examService } from "@/services/exam.service";
import { examGenerateSchema } from "@/lib/validation/exam-schemas";

export const maxDuration = 120;
type Context = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, context: Context) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("adaptive-read", user.id);
    const { path } = await context.params;
    const endpoint = path.join("/");
    if (endpoint === "evidence") {
      const conceptId = z.string().min(1).parse(new URL(request.url).searchParams.get("conceptId"));
      return apiSuccess(await adaptiveRepository.evidenceHistory(user.id, conceptId));
    }
    if (endpoint === "subjects") return apiSuccess({ presets: SUBJECTS, subjects: await adaptiveRepository.subjects(user.id) });
    if (!["overview", "curriculum", "knowledge-graph", "mastery", "recommendations", "study-plan"].includes(endpoint)) throw Errors.notFound();
    const query = new URL(request.url).searchParams;
    const subjectId = query.get("subjectId") ?? undefined;
    if (endpoint === "knowledge-graph" && subjectId) {
      const paging = z.object({ limit: z.coerce.number().int().min(1).max(100).default(40), cursor: z.string().min(1).optional() }).parse({ limit: query.get("limit") ?? undefined, cursor: query.get("cursor") ?? undefined });
      return apiSuccess(await adaptiveRepository.conceptPage(user.id, subjectId, paging.limit, paging.cursor));
    }
    const overview = await service.overview(user.id, subjectId);
    if (endpoint === "curriculum") return apiSuccess(overview.curricula);
    if (endpoint === "knowledge-graph") return apiSuccess({ concepts: overview.concepts });
    if (endpoint === "mastery") return apiSuccess({ mastery: overview.mastery, concepts: overview.concepts });
    if (endpoint === "recommendations") return apiSuccess(overview.recommendations);
    if (endpoint === "study-plan") return apiSuccess(overview.tasks);
    return apiSuccess(overview);
  } catch (error) { return handleApiError(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("generate", user.id);
    const { path } = await context.params;
    const endpoint = path.join("/");
    const raw: unknown = await request.json();
    if (["onboarding", "curriculum/generate"].includes(endpoint)) {
      const subject = await service.onboard(user.id, onboardingSchema.parse(raw));
      await service.generatePlan(user.id, subject.id);
      return apiSuccess(subject, 201);
    }
    if (endpoint === "subjects") {
      const input = z.object({ name: z.string().trim().min(2).max(100) }).parse(raw);
      // Subject creation uses full onboarding so an empty shell is never mistaken for a curriculum.
      return apiSuccess(await service.onboard(user.id, onboardingSchema.parse({ subject: input.name, mode: "SUBJECT", goals: `Learn ${input.name}` })), 201);
    }
    if (endpoint === "study-plan/generate") {
      const { subjectId } = z.object({ subjectId: z.string().min(1) }).parse(raw);
      return apiSuccess(await service.generatePlan(user.id, subjectId), 201);
    }
    if (["adaptive-quiz", "diagnostic"].includes(endpoint)) {
      const input = practiceSchema.parse(raw);
      return apiSuccess(await service.generateQuiz(user.id, { ...input, purpose: endpoint === "diagnostic" ? "DIAGNOSTIC" : input.purpose }), 201);
    }
    if (endpoint === "adaptive-exam") {
      const input = practiceSchema.extend({ mode: z.enum(["WRITTEN", "AUDIO_VIVA", "MIXED"]).default("WRITTEN") }).parse(raw);
      const overview = await service.overview(user.id, input.subjectId);
      if (input.conceptId && !overview.concepts.some(c => c.id === input.conceptId)) throw Errors.notFound("Concept not found.");
      const concept = overview.concepts.find(c => c.id === input.conceptId) ?? overview.concepts.find(c => c.category === "Needs Practice") ?? overview.concepts[0];
      if (!concept || !overview.curricula[0]) throw Errors.validation("Create a curriculum first.");
      const docIds = overview.profile?.mode === "DOCUMENT" ? [...new Set(concept.sources.flatMap(s => s.documentId ? [s.documentId] : []))] : [];
      if (overview.profile?.mode === "DOCUMENT" && !docIds.length) throw Errors.validation("Attach PDF evidence first.");
      const exam = await examService.generateExam(user.id, examGenerateSchema.parse({ documentIds: docIds, curriculumId: overview.curricula[0].id,
        subject: overview.subjects.find(s => s.id === input.subjectId)?.name ?? "Learning subject", chapterTopic: concept.name,
        weakTopics: [concept.name], mode: input.mode, difficulty: input.difficulty ?? concept.difficulty,
        language: overview.profile?.language ?? "en-IN", questionCount: 5 }));
      return apiSuccess({ id: exam.id }, 201);
    }
    throw Errors.notFound();
  } catch (error) { return handleApiError(error); }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("adaptive-write", user.id);
    const { path } = await context.params;
    if (path.length !== 2 || path[0] !== "study-tasks") throw Errors.notFound();
    return apiSuccess(await service.updateTask(user.id, path[1], taskUpdateSchema.parse(await request.json())));
  } catch (error) { return handleApiError(error); }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("adaptive-write", user.id);
    const { path } = await context.params;
    if (path.join("/") !== "profile") throw Errors.notFound();
    return apiSuccess(await service.reset(user.id));
  } catch (error) { return handleApiError(error); }
}
