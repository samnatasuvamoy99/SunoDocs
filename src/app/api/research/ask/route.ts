import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { researchService } from "@/services/research.service";

export const maxDuration = 60;

const schema = z.object({
  sessionId: z.string().min(1),
  question: z.string().trim().min(2).max(1500),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("research", user.id);
    const parsed = schema.parse(await request.json());
    const reply = await researchService.askFollowUp({
      userId: user.id,
      ...parsed,
    });
    return apiSuccess(reply, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
