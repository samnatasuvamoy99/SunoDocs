import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { researchService } from "@/services/research.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ researchId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { researchId } = await context.params;
    const exported = await researchService.exportMarkdown(researchId, user.id);
    return apiSuccess(exported);
  } catch (error) {
    return handleApiError(error);
  }
}
