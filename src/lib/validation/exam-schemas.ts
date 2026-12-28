import { z } from "zod";
import { languageCodeSchema } from "./schemas";

export const examModeSchema = z.enum(["WRITTEN", "AUDIO_VIVA", "MIXED"]);

export const examQuestionTypeSchema = z.enum([
  "MCQ",
  "TRUE_FALSE",
  "SHORT_ANSWER",
  "LONG_ANSWER",
  "CONCEPTUAL",
  "NUMERICAL",
  "APPLICATION",
  "SCENARIO",
]);

export const examAnswerMethodSchema = z.enum(["MCQ", "WRITTEN", "AUDIO"]);

export const examDifficultySchema = z.enum(["EASY", "MEDIUM", "HARD"]);

export const visitStatusSchema = z.enum([
  "NOT_VISITED",
  "NOT_ANSWERED",
  "ANSWERED",
  "MARKED_FOR_REVIEW",
  "ANSWERED_AND_MARKED",
]);

export const examGenerateSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  subject: z.string().trim().min(1).max(80).default("General"),
  documentIds: z.array(z.string().min(1)).max(10).default([]),
  curriculumId: z.string().min(1).optional(),
  chapterTopic: z.string().trim().max(160).optional(),
  mode: examModeSchema.default("WRITTEN"),
  difficulty: examDifficultySchema.default("MEDIUM"),
  language: languageCodeSchema.default("en-IN"),
  questionCount: z.number().int().min(3).max(20).default(5),
  durationMinutes: z.number().int().min(5).max(180).default(20),
  totalMarks: z.number().min(3).max(200).default(20),
  negativeMarking: z.number().min(0).max(5).default(0),
  questionTypes: z
    .array(examQuestionTypeSchema)
    .min(1)
    .default(["MCQ", "SHORT_ANSWER"]),
  preserveTechTerms: z.boolean().default(true),
  includeExternal: z.boolean().default(false),
  weakTopics: z.array(z.string().trim().min(1)).max(8).optional(),
}).refine(v => v.documentIds.length > 0 || Boolean(v.curriculumId), { message: "Select documents or an approved curriculum.", path: ["documentIds"] });

export const rubricItemSchema = z.object({
  criterion: z.string().trim().min(1).max(120),
  marks: z.number().min(0.5).max(50),
});

export const generatedExamQuestionSchema = z.object({
  questionType: examQuestionTypeSchema,
  answerMethod: examAnswerMethodSchema.optional(),
  prompt: z.string().trim().min(5),
  topic: z.string().trim().min(1).max(100).default("General"),
  difficulty: examDifficultySchema.optional(),
  marks: z.number().positive().max(50).optional(),
  options: z.array(z.string().trim().min(1)).default([]),
  correctAnswer: z.string().trim().min(1).default(""),
  expectedAnswer: z.string().trim().min(3),
  markingRubric: z.array(rubricItemSchema).default([]),
  sourceDocumentId: z.string().nullable().optional(),
  sourcePage: z.number().int().positive().nullable().optional(),
  conceptId: z.string().nullable().optional(),
});

export const generatedExamPayloadSchema = z.object({
  title: z.string().trim().min(2).max(160),
  questions: z.array(generatedExamQuestionSchema).min(1).max(25),
});

export const saveExamAnswerSchema = z.object({
  questionId: z.string().min(1),
  selectedOption: z.string().max(1000).nullable().optional(),
  writtenAnswer: z.string().max(10_000).nullable().optional(),
  audioTranscript: z.string().max(5000).nullable().optional(),
  audioProvider: z.string().max(60).nullable().optional(),
  ttsProvider: z.string().max(60).nullable().optional(),
  visitStatus: visitStatusSchema.optional(),
  isConfirmed: z.boolean().optional(),
});

export const submitExamSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const evaluateAudioAnswerSchema = z.object({
  questionId: z.string().min(1),
  transcript: z.string().trim().min(1, "Transcript cannot be empty.").max(5000),
  audioProvider: z.string().max(60).optional(),
});

export const llmEvaluationSchema = z.object({
  marksAwarded: z.number().min(0),
  correctness: z.enum(["EXCELLENT", "GOOD", "PARTIAL", "INCORRECT", "UNANSWERED"]),
  feedback: z.string().trim().min(3),
  missingConcepts: z.array(z.string().trim().min(1)).default([]),
  suggestedAnswer: z.string().trim().min(1),
  rubricBreakdown: z
    .array(
      z.object({
        criterion: z.string(),
        awarded: z.number().min(0),
        max: z.number().min(0),
      })
    )
    .default([]),
});

export type ExamGenerateInput = z.infer<typeof examGenerateSchema>;
export type SaveExamAnswerInput = z.infer<typeof saveExamAnswerSchema>;
