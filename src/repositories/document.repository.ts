import { Prisma, type DocumentStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { NormalizedExtractedPage } from "@/lib/sarvam/document-ai";
import { shouldAnalyzeVisualPage } from "@/lib/visual/vision";
import { chunkRepository } from "@/repositories/chunk.repository";
import { chunkDocumentPages } from "@/lib/rag/chunker";
import { Errors } from "@/lib/errors/app-error";

export interface ListDocumentsParams {
  userId: string;
  search?: string;
  status?: DocumentStatus | "ALL";
  sort?: "newest" | "oldest" | "title" | "recent";
  page?: number;
  limit?: number;
}

export const documentRepository = {
  async listByUser(params: ListDocumentsParams) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(50, Math.max(1, params.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.DocumentWhereInput = {
      userId: params.userId,
      ...(params.status && params.status !== "ALL"
        ? { status: params.status }
        : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { title: { contains: params.search.trim(), mode: "insensitive" } },
              {
                originalFilename: {
                  contains: params.search.trim(),
                  mode: "insensitive",
                },
              },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.DocumentOrderByWithRelationInput =
      params.sort === "oldest"
        ? { createdAt: "asc" }
        : params.sort === "title"
          ? { title: "asc" }
          : params.sort === "recent"
            ? { lastOpenedAt: { sort: "desc", nulls: "last" } }
            : { createdAt: "desc" };

    const [items, total] = await Promise.all([
      prisma.document.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          readingProgress: {
            where: { userId: params.userId },
            select: {
              currentPage: true,
              progressPercent: true,
              lastReadAt: true,
            },
          },
          _count: {
            select: { pages: true, bookmarks: true },
          },
        },
      }),
      prisma.document.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  },

  async findByIdForUser(documentId: string, userId: string) {
    return prisma.document.findFirst({
      where: { id: documentId, userId },
      include: {
        readingProgress: {
          where: { userId },
          take: 1,
        },
        bookmarks: {
          where: { userId },
          orderBy: { pageNumber: "asc" },
        },
        _count: {
          select: { pages: true, chunks: true },
        },
      },
    });
  },

  async findByHashForUser(userId: string, fileHash: string) {
    return prisma.document.findFirst({
      where: { userId, fileHash },
      select: { id: true, title: true, status: true },
    });
  },

  async createWithQuotaIncrement(data: {
    id: string;
    userId: string;
    title: string;
    originalFilename: string;
    cloudinaryPublicId: string;
    cloudinaryResourceType: string;
    cloudinaryFormat: string;
    fileSizeBytes: number;
    fileHash: string;
    pageCount: number;
    detectedLanguage: "EN_IN" | "BN_IN" | "HI_IN";
  }) {
    return prisma.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: {
          id: data.id,
          userId: data.userId,
          title: data.title,
          originalFilename: data.originalFilename,
          storageProvider: "CLOUDINARY",
          cloudinaryPublicId: data.cloudinaryPublicId,
          cloudinaryResourceType: data.cloudinaryResourceType,
          cloudinaryFormat: data.cloudinaryFormat,
          mimeType: "application/pdf",
          fileSizeBytes: data.fileSizeBytes,
          fileHash: data.fileHash,
          pageCount: data.pageCount,
          detectedLanguage: data.detectedLanguage,
          status: "UPLOADED",
        },
      });

      await tx.user.update({
        where: { id: data.userId },
        data: {
          storageUsedBytes: { increment: data.fileSizeBytes },
        },
      });

      return doc;
    });
  },

  async saveExtractedPagesAndComplete(
    documentId: string,
    userId: string,
    title: string,
    pages: NormalizedExtractedPage[],
    batchMeta: Prisma.InputJsonValue
  ) {
    return prisma.$transaction(
      async (tx) => {
        // Two server processes must not republish chunks with different citation IDs.
        const [locked] = await tx.$queryRaw<Array<{ status: DocumentStatus }>>`SELECT status FROM "Document" WHERE id = ${documentId} AND "userId" = ${userId} FOR UPDATE`;
        if (!locked) throw Errors.notFound("Document not found.");
        if (locked.status === "COMPLETED") return tx.document.findUniqueOrThrow({ where: { id: documentId } });
        const BATCH_SIZE = 25;
        for (let start = 0; start < pages.length; start += BATCH_SIZE) {
          const slice = pages.slice(start, start + BATCH_SIZE);
          const values = slice.map((page) => {
            const pageId = `pg_${documentId.slice(0, 12)}_${page.pageNumber}`;
            return Prisma.sql`(
              ${pageId},
              ${documentId},
              ${page.pageNumber},
              ${page.content},
              ${page.markdown},
              ${page.tokenCount},
              ${page.hasImages},
              ${JSON.stringify(page.ocrMetadata)}::jsonb,
              ${shouldAnalyzeVisualPage(page) ? "PENDING" : "SKIPPED"}::"VisualProcessingStatus",
              NOW(),
              NOW()
            )`;
          });

          if (values.length > 0) {
            await tx.$executeRaw(
              Prisma.sql`
                INSERT INTO "DocumentPage" (
                  "id", "documentId", "pageNumber", "content", "markdown",
                  "tokenCount", "hasImages", "ocrMetadata", "visualStatus", "createdAt", "updatedAt"
                )
                VALUES ${Prisma.join(values)}
                ON CONFLICT ("documentId", "pageNumber") DO UPDATE SET
                  "content" = EXCLUDED."content",
                  "markdown" = EXCLUDED."markdown",
                  "tokenCount" = EXCLUDED."tokenCount",
                  "hasImages" = EXCLUDED."hasImages",
                  "ocrMetadata" = EXCLUDED."ocrMetadata",
                  "visualStatus" = CASE WHEN "DocumentPage"."visualStatus" = 'COMPLETED' THEN 'COMPLETED'::"VisualProcessingStatus" ELSE EXCLUDED."visualStatus" END,
                  "updatedAt" = NOW()
              `
            );
          }
        }

        // Publish FTS-ready chunks atomically before marking the document ready.
        const extracted = await tx.documentPage.findMany({ where: { documentId }, orderBy: { pageNumber: "asc" }, select: { id: true, pageNumber: true, content: true } });
        const chunks = chunkDocumentPages(extracted);
        await chunkRepository.replaceDocumentChunks(documentId, chunks, null, [], tx);

        const updated = await tx.document.update({
          where: { id: documentId },
          data: {
            status: "COMPLETED",
            processingError: null,
            processedAt: new Date(),
            sarvamBatchMeta: batchMeta,
          },
        });

        await tx.notification.create({
          data: {
            userId,
            type: "DOCUMENT_READY",
            title: "Document ready to study",
            body: `"${title}" (${pages.length} page${pages.length === 1 ? "" : "s"}) has been extracted and indexed.`,
            href: `/dashboard/reader/${documentId}`,
          },
        });

        return updated;
      },
      { maxWait: 15_000, timeout: 60_000 }
    );
  },

  async deleteWithAssetsAndQuota(documentId: string, userId: string) {
    return prisma.$transaction(async (tx) => {
      const doc = await tx.document.findFirst({
        where: { id: documentId, userId },
        include: {
          audioAssets: {
            select: {
              id: true,
              cloudinaryPublicId: true,
              cloudinaryResourceType: true,
            },
          },
        },
      });
      if (!doc) return null;

      // Remove live PDF references from adaptive assessments while retaining
      // scored learning history and its concept association.
      await tx.quizQuestion.updateMany({ where: { quiz: { userId }, provenance: { path: ["documentId"], equals: doc.id } },
        data: { sourcePage: null, provenance: { type: "DOCUMENT_REMOVED" } } });
      await tx.examQuestion.updateMany({ where: { exam: { userId }, sourceDocumentId: doc.id },
        data: { sourceDocumentId: null, sourcePage: null, sourceChunkId: null } });
      await tx.studyTask.updateMany({ where: { userId, href: { startsWith: `/dashboard/reader/${doc.id}` } },
        data: { href: "/dashboard/adaptive-learning" } });

      await tx.document.delete({ where: { id: doc.id } });

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { storageUsedBytes: true },
      });
      const currentUsed = Number(user?.storageUsedBytes ?? 0);
      const nextUsed = Math.max(0, currentUsed - doc.fileSizeBytes);

      await tx.user.update({
        where: { id: userId },
        data: { storageUsedBytes: BigInt(nextUsed) },
      });

      return doc;
    });
  },
};
