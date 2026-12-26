import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { languageCodeSchema } from "@/lib/validation/schemas";
import { researchService } from "@/services/research.service";

export const maxDuration = 60;

const schema = z.object({
  query: z.string().trim().min(3).max(1000),
  mode: z
    .enum(["QUICK", "DEEP", "COMPARE", "BEGINNER", "WITH_DOCUMENTS"])
    .default("QUICK"),
  language: languageCodeSchema.default("en-IN"),
  documentIds: z.array(z.string().min(1)).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("research", user.id);
    const parsed = schema.parse(await request.json());
    const session = await researchService.runResearch({
      userId: user.id,
      ...parsed,
    });
    return apiSuccess(session, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
