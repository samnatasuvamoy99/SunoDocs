import { prisma } from "@/lib/db/prisma";
import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";

export async function GET(request: Request) {
  try {
    const user = await requireApiSession(request);
    const bookmarks = await prisma.bookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        document: {
          select: {
            id: true,
            title: true,
            pageCount: true,
            status: true,
          },
        },
      },
    });
    return apiSuccess(bookmarks);
  } catch (error) {
    return handleApiError(error);
  }
}
