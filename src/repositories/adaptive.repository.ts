import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors/app-error";
import { assertAcyclic, canonicalName } from "@/lib/adaptive/core";
import { learningModelConfig } from "@/lib/adaptive/config";
import type { CurriculumInput, OnboardingInput, VerifiedLearningSource } from "@/lib/adaptive/schemas";

export const conceptInclude = {
  sources: { take: 12, orderBy: { retrievedAt: "desc" as const }, include: { visualElement: { select: { boundingBox: true, type: true } } } },
  prerequisites: true, dependents: true,
  mastery: true,
} satisfies Prisma.ConceptInclude;

export async function serializable<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await prisma.$transaction(work, { isolationLevel: "Serializable", timeout: 20000 }); }
    catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || !["P2034", "P2002"].includes(error.code) || attempt >= 3) throw error;
    }
  }
}

export const adaptiveRepository = {
  async knowledgeSummary(userId: string, subjectId?: string) {
    const policy = learningModelConfig().thresholds;
    const scope = { userId, ...(subjectId ? { concept: { subjectId } } : {}) };
    const [total, assessed, estimates, weak, strong] = await Promise.all([
      prisma.concept.count({ where: { subject: { userId }, ...(subjectId ? { subjectId } : {}) } }),
      prisma.userConceptMastery.count({ where: { ...scope, assessedAttempts: { gt: 0 } } }),
      prisma.userConceptMastery.aggregate({ where: { ...scope, assessedAttempts: { gte: policy.minimumEvidence } }, _avg: { masteryProbability: true }, _count: { id: true } }),
      prisma.userConceptMastery.count({ where: { ...scope, assessedAttempts: { gte: policy.minimumEvidence }, masteryProbability: { lt: policy.developing } } }),
      prisma.userConceptMastery.count({ where: { ...scope, assessedAttempts: { gte: policy.minimumEvidence }, masteryProbability: { gte: policy.proficient } } }),
    ]);
    return { total, assessed, sufficientEvidence: estimates._count.id, unassessed: total - assessed,
      estimate: estimates._avg.masteryProbability, weak, strong };
  },
  async evidenceHistory(userId: string, conceptId: string) {
    const concept = await prisma.concept.findFirst({ where: { id: conceptId, subject: { userId } }, select: { id: true } });
    if (!concept) throw Errors.notFound("Concept not found.");
    const [events, history, evaluations] = await Promise.all([
      prisma.learningEvent.findMany({ where: { userId, conceptId }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, type: true, evidence: true, status: true, createdAt: true } }),
      prisma.masteryHistory.findMany({ where: { mastery: { userId, conceptId } }, orderBy: { createdAt: "desc" }, take: 30 }),
      prisma.examEvaluation.findMany({ where: { attempt: { userId }, question: { conceptId } }, orderBy: { evaluatedAt: "desc" }, take: 20, select: { missingConcepts: true } }),
    ]);
    const misconceptions = [...new Set(evaluations.flatMap(e => Array.isArray(e.missingConcepts) ? e.missingConcepts.filter((v): v is string => typeof v === "string") : []))];
    return { events, history, misconceptions };
  },
  async ownedSubject(userId: string, subjectId: string) {
    const subject = await prisma.learningSubject.findFirst({ where: { id: subjectId, userId } });
    if (!subject) throw Errors.notFound("Learning subject not found.");
    return subject;
  },
  async profile(userId: string) { return prisma.userLearningProfile.findUnique({ where: { userId } }); },
  async subjects(userId: string) {
    return prisma.learningSubject.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100,
      include: { _count: { select: { concepts: true } } } });
  },
  async concepts(userId: string, subjectId: string) {
    await this.ownedSubject(userId, subjectId);
    return prisma.concept.findMany({ where: { subjectId, subject: { userId } }, include: conceptInclude,
      orderBy: { createdAt: "asc" }, take: 200 });
  },
  async conceptPage(userId: string, subjectId: string, limit: number, cursor?: string) {
    await this.ownedSubject(userId, subjectId);
    if (cursor && !await prisma.concept.findFirst({ where: { id: cursor, subjectId, subject: { userId } }, select: { id: true } })) throw Errors.validation("Invalid concept cursor.");
    const rows = await prisma.concept.findMany({ where: { subjectId, subject: { userId } }, include: conceptInclude,
      orderBy: { id: "asc" }, take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    return { concepts: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null };
  },
  async saveCurriculum(userId: string, input: OnboardingInput, data: CurriculumInput, sources: VerifiedLearningSource[], cacheKey: string, modelUsed: string, generationMs: number) {
    return serializable(async tx => {
      const subject = await tx.learningSubject.upsert({
        where: { userId_canonicalName: { userId, canonicalName: canonicalName(input.subject) } },
        create: { userId, name: input.subject, canonicalName: canonicalName(input.subject) }, update: {},
      });
      const cached = await tx.curriculum.findUnique({ where: { cacheKey } });
      if (!cached) {
        const latest = await tx.curriculum.aggregate({ where: { subjectId: subject.id }, _max: { version: true } });
        await tx.curriculum.create({ data: { subjectId: subject.id, version: (latest._max.version ?? 0) + 1,
          cacheKey, language: input.language, mode: input.mode, modules: data.modules, modelUsed, generationMs } });
        // Batch writes keep a complete curriculum well within the transaction
        // deadline even when the database has substantial network latency.
        await tx.concept.createMany({ data: data.concepts.map(c => ({ subjectId: subject.id, canonicalName: canonicalName(c.name), name: c.name,
          description: c.description, objectives: c.objectives, assessmentObjectives: c.assessmentObjectives,
          aliases: c.aliases, module: c.module, difficulty: c.difficulty, estimatedMinutes: c.estimatedMinutes })), skipDuplicates: true });
        const concepts = await tx.concept.findMany({ where: { subjectId: subject.id }, select: { id: true, canonicalName: true } });
        const ids = new Map(data.concepts.map(c => [c.key, concepts.find(row => row.canonicalName === canonicalName(c.name))!.id]));
        const [chunks, visuals] = await Promise.all([
          tx.documentChunk.findMany({ where: { id: { in: sources.flatMap(s => s.chunkId ? [s.chunkId] : []) }, document: { userId } }, select: { id: true, documentId: true, pageNumber: true } }),
          tx.documentVisualElement.findMany({ where: { id: { in: sources.flatMap(s => s.visualElementId ? [s.visualElementId] : []) }, document: { userId } }, select: { id: true, documentId: true, pageNumber: true } }),
        ]);
        const sourceRows: Prisma.ConceptSourceCreateManyInput[] = [];
        for (const c of data.concepts) {
          const referenced = sources.filter(s => c.sourceKeys.includes(s.key));
          if (!referenced.length) referenced.push({ key: `ai:${cacheKey}`, type: "AI_GENERATED", title: "AI-generated curriculum", excerpt: c.description });
          for (const s of referenced) {
            const { key, ...source } = s;
            // Verify supplied document references again inside the storage transaction.
            if (s.documentId) {
              const chunk = chunks.find(row => row.id === s.chunkId && row.documentId === s.documentId && row.pageNumber === s.pageNumber);
              const visual = visuals.find(row => row.id === s.visualElementId && row.documentId === s.documentId && row.pageNumber === s.pageNumber);
              if ((s.chunkId && !chunk) || (s.visualElementId && !visual) || (!chunk && !visual)) throw Errors.validation("Unverified document or visual source.");
            }
            sourceRows.push({ conceptId: ids.get(c.key)!, key, ...source });
          }
        }
        await tx.conceptSource.createMany({ data: sourceRows, skipDuplicates: true });
        const relationshipRows: Prisma.ConceptRelationshipCreateManyInput[] = [];
        for (const c of data.concepts) {
          for (const [kind, keys] of [["PREREQUISITE", c.prerequisites], ["RELATED", c.related]] as const) {
            for (const key of keys) {
              const conceptId = ids.get(c.key)!, prerequisiteId = ids.get(key)!;
              relationshipRows.push({ conceptId, prerequisiteId, kind });
            }
          }
        }
        await tx.conceptRelationship.createMany({ data: relationshipRows, skipDuplicates: true });
        // Validate the union with earlier curriculum versions, not just the new batch.
        const all = await tx.concept.findMany({ where: { subjectId: subject.id }, select: { id: true } });
        const edges = await tx.conceptRelationship.findMany({ where: { kind: "PREREQUISITE", concept: { subjectId: subject.id } } });
        assertAcyclic(all.map(c => c.id), edges.map(e => ({ from: e.conceptId, to: e.prerequisiteId })));
      }
      await tx.userLearningProfile.upsert({ where: { userId },
        create: { userId, activeSubjectId: subject.id, mode: input.mode, level: input.level, goals: input.goals,
          dailyMinutes: input.dailyMinutes, language: input.language, examDate: input.examDate ? new Date(input.examDate) : null, activities: input.activities },
        update: { activeSubjectId: subject.id, mode: input.mode, level: input.level, goals: input.goals,
          dailyMinutes: input.dailyMinutes, language: input.language, examDate: input.examDate ? new Date(input.examDate) : null, activities: input.activities } });
      return subject;
    });
  },
};
