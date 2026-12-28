import { z } from "zod";
import { assertAcyclic, canonicalName } from "./core";

export const SUBJECTS = ["Data Structures and Algorithms", "Database Management Systems", "Operating Systems", "Computer Networks", "Object-Oriented Programming", "Machine Learning", "Mathematics", "Physics", "Web Development"];
export const onboardingSchema = z.object({
  subject: z.string().trim().min(2).max(100),
  mode: z.enum(["DOCUMENT", "SUBJECT"]),
  documentIds: z.array(z.string().min(1)).max(5).default([]),
  level: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "NOT_SURE"]).default("NOT_SURE"),
  goals: z.string().trim().min(3).max(1500),
  dailyMinutes: z.number().int().min(5).max(480).default(30),
  language: z.enum(["en-IN", "bn-IN", "hi-IN"]).default("en-IN"),
  examDate: z.iso.date().nullable().optional(),
  activities: z.array(z.enum(["LEARN", "QUIZ", "REVISION", "FLASHCARDS", "AUDIO", "EXAM"])).min(1).max(6).default(["LEARN", "QUIZ", "REVISION"]),
}).refine(v => v.mode !== "DOCUMENT" || v.documentIds.length > 0, { message: "Select at least one ready PDF.", path: ["documentIds"] });

const text = z.string().trim().min(1).max(500);
export const curriculumSchema = z.object({
  modules: z.array(z.object({ name: text, objectives: z.array(text).min(1).max(8) })).min(1).max(10),
  concepts: z.array(z.object({
    key: z.string().regex(/^[a-z0-9_-]{1,60}$/),
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().min(10).max(2500),
    module: text,
    objectives: z.array(text).min(1).max(8),
    assessmentObjectives: z.array(text).min(1).max(6),
    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
    estimatedMinutes: z.number().int().min(5).max(120),
    aliases: z.object({ en: z.array(text).max(5), bn: z.array(text).max(5), hi: z.array(text).max(5) }),
    prerequisites: z.array(z.string()).max(10),
    related: z.array(z.string()).max(10).default([]),
    // IDs must be copied from server-supplied evidence, never URLs or invented pages.
    sourceKeys: z.array(z.string()).max(8),
  })).min(3).max(40),
}).superRefine((value, ctx) => {
  const keys = value.concepts.map(c => c.key);
  const names = value.concepts.map(c => canonicalName(c.name));
  if (new Set(names).size !== names.length) ctx.addIssue({ code: "custom", message: "Duplicate concept names" });
  const modules = new Set(value.modules.map(m => m.name));
  for (const concept of value.concepts) {
    if (!modules.has(concept.module)) ctx.addIssue({ code: "custom", message: "Unknown module" });
    if (concept.related.some(k => !keys.includes(k) || k === concept.key)) ctx.addIssue({ code: "custom", message: "Invalid related concept" });
  }
  try { assertAcyclic(keys, value.concepts.flatMap(c => c.prerequisites.map(p => ({ from: c.key, to: p })))); }
  catch (error) { ctx.addIssue({ code: "custom", message: error instanceof Error ? error.message : "Invalid graph" }); }
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type CurriculumInput = z.infer<typeof curriculumSchema>;

export const practiceSchema = z.object({
  subjectId: z.string().min(1),
  conceptId: z.string().optional(),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),
  purpose: z.enum(["DIAGNOSTIC", "PRACTICE", "WEAK_TOPICS"]).default("PRACTICE"),
});
export const taskUpdateSchema = z.object({
  status: z.enum(["PENDING", "COMPLETED", "POSTPONED"]).optional(),
  day: z.iso.date().optional(),
}).refine(v => v.status !== undefined || v.day !== undefined, "Choose a task update.");

export interface VerifiedLearningSource {
  key: string; type: "DOCUMENT" | "WEB" | "AI_GENERATED";
  title: string; excerpt: string; documentId?: string; chunkId?: string;
  visualElementId?: string; pageNumber?: number; url?: string;
}
export function safeEducationalUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      /(^|\.)(edu|ac\.in|ac\.uk|mit\.edu|openstax\.org|khanacademy\.org|ocw\.mit\.edu|developer\.mozilla\.org|postgresql\.org|react\.dev|nextjs\.org|prisma\.io|python\.org|w3\.org|numpy\.org|pytorch\.org|tensorflow\.org|freecodecamp\.org)$/.test(url.hostname.toLowerCase());
  } catch { return false; }
}
export function validateSourceKeys(curriculum: CurriculumInput, sources: VerifiedLearningSource[], documentMode: boolean) {
  const allowed = new Map(sources.map(s => [s.key, s]));
  for (const concept of curriculum.concepts) {
    if (concept.sourceKeys.some(key => !allowed.has(key))) throw new Error("Curriculum cites unknown evidence");
    if (documentMode && !concept.sourceKeys.some(key => allowed.get(key)?.type === "DOCUMENT")) throw new Error("Document concepts must cite supplied evidence");
  }
}
