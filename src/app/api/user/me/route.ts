import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import {
  codeToPrismaLang,
  prismaLangToCode,
  requireApiSession,
} from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    preferredLanguage: z.enum(["en-IN", "bn-IN", "hi-IN"]).optional(),
  })
  .refine(
    (v) => v.name !== undefined || v.preferredLanguage !== undefined,
    "Provide at least one field to update."
  );

export async function GET(request: Request) {
  try {
    const sessionUser = await requireApiSession(request);
    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        preferredLanguage: true,
        storageUsedBytes: true,
        storageQuotaBytes: true,
        learningStreak: true,
        createdAt: true,
      },
    });

    if (!user) {
      return apiSuccess(null, 404);
    }

    return apiSuccess({
      ...user,
      storageUsedBytes: Number(user.storageUsedBytes),
      storageQuotaBytes: Number(user.storageQuotaBytes),
      languageCode: prismaLangToCode(user.preferredLanguage),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const sessionUser = await requireApiSession(request);
    const raw = await request.json();
    const parsed = updateProfileSchema.parse(raw);

    const updated = await prisma.user.update({
      where: { id: sessionUser.id },
      data: {
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.preferredLanguage !== undefined
          ? { preferredLanguage: codeToPrismaLang(parsed.preferredLanguage) }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        preferredLanguage: true,
      },
    });

    return apiSuccess({
      ...updated,
      languageCode: prismaLangToCode(updated.preferredLanguage),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
