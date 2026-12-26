import { z } from "zod";

export const languageCodeSchema = z.enum(["en-IN", "bn-IN", "hi-IN"]);

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name is too long."),
    email: z.string().trim().email("Please enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password is too long."),
    confirmPassword: z.string(),
    preferredLanguage: languageCodeSchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const chatRequestSchema = z.object({
  documentId: z.string().min(1),
  conversationId: z.string().min(1).optional(),
  question: z.string().trim().min(2).max(2000),
  language: languageCodeSchema.default("en-IN"),
});

export const summaryGenerateSchema = z.object({
  documentId: z.string().min(1),
  summaryType: z.enum([
    "SHORT",
    "DETAILED",
    "BEGINNER",
    "IMPORTANT_POINTS",
    "EXAM_NOTES",
  ]),
  language: languageCodeSchema.default("en-IN"),
  pageStart: z.number().int().positive().optional(),
  pageEnd: z.number().int().positive().optional(),
});

export const quizGenerateSchema = z.object({
  documentId: z.string().min(1),
  pageStart: z.number().int().positive().optional(),
  pageEnd: z.number().int().positive().optional(),
  questionCount: z.number().int().min(3).max(20).default(5),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).default("MEDIUM"),
  questionTypes: z
    .array(z.enum(["MCQ", "TRUE_FALSE", "CONCEPTUAL"]))
    .min(1)
    .default(["MCQ"]),
  language: languageCodeSchema.default("en-IN"),
});

export const flashcardGenerateSchema = z.object({
  documentId: z.string().min(1),
  pageStart: z.number().int().positive().optional(),
  pageEnd: z.number().int().positive().optional(),
  count: z.number().int().min(3).max(30).default(10),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).default("MEDIUM"),
  language: languageCodeSchema.default("en-IN"),
});

export const ttsGenerateSchema = z.object({
  text: z.string().trim().min(1).max(2500),
  language: languageCodeSchema.default("en-IN"),
  speaker: z.string().trim().min(1).max(80).optional(),
  sourceType: z.enum(["CHAT_MESSAGE", "SUMMARY", "CUSTOM_TEXT"]),
  documentId: z.string().min(1).optional(),
  messageId: z.string().min(1).optional(),
  summaryId: z.string().min(1).optional(),
  title: z.string().trim().min(1).max(160).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
export type SummaryGenerateInput = z.infer<typeof summaryGenerateSchema>;
export type QuizGenerateInput = z.infer<typeof quizGenerateSchema>;
export type FlashcardGenerateInput = z.infer<typeof flashcardGenerateSchema>;
export type TtsGenerateInput = z.infer<typeof ttsGenerateSchema>;
