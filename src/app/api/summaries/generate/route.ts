import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { summaryService } from "@/services/summary.service";

export const maxDuration = 90;

const bodySchema = z.object({
  documentId: z.string().min(1),
  summaryType: z.enum([
    "SHORT",
    "DETAILED",
    "BEGINNER",
    "IMPORTANT_POINTS",
    "EXAM_NOTES",
  ]),
  language: z.enum(["en-IN", "bn-IN", "hi-IN"]).default("en-IN"),
  pageStart: z.number().int().positive().optional(),
  pageEnd: z.number().int().positive().optional(),
  forceRegenerate: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("generate", user.id);

    const raw = await request.json();
    const parsed = bodySchema.parse(raw);

    const result = await summaryService.generateOrGetCached({
      userId: user.id,
      ...parsed,
    });

    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
