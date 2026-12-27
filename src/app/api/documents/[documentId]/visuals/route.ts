import { after } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { prisma } from "@/lib/db/prisma";
import { getVisualProgress, processNextVisualPage, refreshVisualEvidence } from "@/services/visual.service";

export const maxDuration = 120;

export async function GET(request: Request, context: { params: Promise<{ documentId: string }> }) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("visual", user.id);
    const { documentId } = await context.params;
    const progress = await getVisualProgress(documentId, user.id);
    if (!progress) throw Errors.notFound("Document not found.");
    if (progress.available && progress.completed + progress.failed < progress.total) {
      after(() => processNextVisualPage(documentId, user.id));
    }
    return apiSuccess(progress);
  } catch (error) { return handleApiError(error); }
}

export async function POST(request: Request, context: { params: Promise<{ documentId: string }> }) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("generate", user.id);
    const { documentId } = await context.params;
    const action = z.union([z.object({ retry: z.literal(true) }), z.object({ reprocess: z.literal(true) })]).parse(await request.json());
    const doc = await prisma.document.findFirst({ where: { id: documentId, userId: user.id }, select: { id: true } });
    if (!doc) throw Errors.notFound("Document not found.");
    if ("reprocess" in action) await refreshVisualEvidence(documentId, user.id);
    else await prisma.documentPage.updateMany({ where: { documentId, visualStatus: "FAILED" }, data: { visualStatus: "PENDING", visualAttempts: 0, visualError: null } });
    const progress = await getVisualProgress(documentId, user.id);
    after(() => processNextVisualPage(documentId, user.id));
    return apiSuccess(progress);
  } catch (error) { return handleApiError(error); }
}
