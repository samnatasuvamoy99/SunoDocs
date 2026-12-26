import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { researchService } from "@/services/research.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ researchId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { researchId } = await context.params;
    const session = await researchService.getSession(researchId, user.id);
    return apiSuccess(session);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ researchId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { researchId } = await context.params;
    const result = await researchService.deleteSession(researchId, user.id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}
