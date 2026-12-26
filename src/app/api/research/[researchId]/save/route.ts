import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { researchService } from "@/services/research.service";

const schema = z.object({
  customTitle: z.string().trim().min(2).max(140).optional(),
  notes: z.string().max(4000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ researchId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { researchId } = await context.params;
    const parsed = schema.parse(await request.json().catch(() => ({})));
    const saved = await researchService.saveSession({
      sessionId: researchId,
      userId: user.id,
      ...parsed,
    });
    return apiSuccess(saved);
  } catch (error) {
    return handleApiError(error);
  }
}
