import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { documentRepository } from "@/repositories/document.repository";
import {
  buildDocumentPdfPublicId,
  storage,
  type DeleteAssetInput,
} from "@/lib/storage";
import {
  extractPagesFromDocAiResults,
  getDocAiJobResults,
  getDocAiJobStatus,
  submitDocAiParseJob,
} from "@/lib/sarvam/document-ai";
import { getSarvamConfig } from "@/lib/sarvam/config";
import { codeToPrismaLang, prismaLangToCode } from "@/lib/auth/session";
import { inspectPdfBytes, splitPdfIntoBatches } from "@/lib/pdf/pdf-utils";
import { indexDocumentChunks } from "@/lib/rag/retrieval";
import { AppError, Errors } from "@/lib/errors/app-error";
import { sanitizeFilename } from "@/lib/utils/format";
import { LIMITS } from "@/constants";
import { singleFlight, mapConcurrent } from "@/lib/utils/async";
import type { LanguageCode, DocumentStatus } from "@/types";

export interface SarvamBatchEntry {
  index: number;
  pageStart: number;
  pageEnd: number;
  jobId: string;
  status: string;
  errorMessage?: string;
}

export interface SarvamBatchMeta {
  batches: SarvamBatchEntry[];
  pagesPerBatch: number;
  submittedAt: string;
}

const MAX_SUPPORTED_PAGES = 100; // 5 x 20-page Sarvam Document AI batches
interface DocumentSyncStatus {
  id: string; status: DocumentStatus; pageCount: number; extractedPagesCount: number;
  processingError: string | null; processedAt: Date | null; batchesCompleted?: number; batchesTotal?: number;
}
const syncOnce = singleFlight<DocumentSyncStatus>();

export function parseBatchMeta(raw: unknown): SarvamBatchMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as { batches?: unknown; pagesPerBatch?: unknown; submittedAt?: unknown };
  if (!Array.isArray(obj.batches)) return null;
  return {
    batches: obj.batches as SarvamBatchEntry[],
    pagesPerBatch: Number(obj.pagesPerBatch ?? 20),
    submittedAt: String(obj.submittedAt ?? ""),
  };
}

function defaultTitleFromFilename(filename: string): string {
  return filename
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "Untitled Document";
}

export const documentService = {
  async uploadAndQueue(params: {
    userId: string;
    fileBytes: Uint8Array;
    originalFilename: string;
    mimeType: string;
    title?: string;
    language: LanguageCode;
  }) {
    const maxBytes = LIMITS.MAX_UPLOAD_MB * 1024 * 1024;
    if (params.fileBytes.byteLength === 0) {
      throw Errors.validation("The uploaded PDF file is empty.");
    }
    if (params.fileBytes.byteLength > maxBytes) {
      throw new AppError(
        "FILE_TOO_LARGE",
        `File exceeds the ${LIMITS.MAX_UPLOAD_MB} MB upload limit.`,
        413
      );
    }

    const lowerName = params.originalFilename.toLowerCase();
    if (
      params.mimeType !== "application/pdf" &&
      !lowerName.endsWith(".pdf")
    ) {
      throw Errors.validation("Only PDF documents (.pdf) are supported.");
    }

    // Validate magic bytes & structure via pdf-lib
    const { pageCount, document: pdfDoc } = await inspectPdfBytes(
      params.fileBytes
    );
    if (pageCount > MAX_SUPPORTED_PAGES) {
      throw new AppError(
        "TOO_MANY_PAGES",
        `This PDF has ${pageCount} pages. Currently up to ${MAX_SUPPORTED_PAGES} pages per document are supported.`,
        422
      );
    }

    // Check duplicate hash for this user
    const fileHash = crypto
      .createHash("sha256")
      .update(params.fileBytes)
      .digest("hex");
    const duplicate = await documentRepository.findByHashForUser(
      params.userId,
      fileHash
    );
    if (duplicate) {
      throw new AppError(
        "DUPLICATE_DOCUMENT",
        `"${duplicate.title}" is already in your library.`,
        409,
        { existingDocumentId: duplicate.id }
      );
    }

    // Check per-user storage quota
    const userQuota = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { storageUsedBytes: true, storageQuotaBytes: true },
    });
    const usedBytes = Number(userQuota?.storageUsedBytes ?? 0);
    const quotaBytes = Number(userQuota?.storageQuotaBytes ?? 209_715_200);
    if (usedBytes + params.fileBytes.byteLength > quotaBytes) {
      throw new AppError(
        "QUOTA_EXCEEDED",
        "You have reached your storage quota. Delete older documents to upload new ones.",
        413
      );
    }

    const documentId = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    const safeFilename = sanitizeFilename(params.originalFilename) || "document.pdf";
    const finalTitle =
      params.title?.trim().slice(0, 120) ||
      defaultTitleFromFilename(params.originalFilename);
    const publicId = buildDocumentPdfPublicId(params.userId, documentId);

    // 1. Upload PDF to private authenticated Cloudinary storage
    const uploaded = await storage.upload({
      publicId,
      body: params.fileBytes,
      resourceType: "raw",
      deliveryType: "authenticated",
      expectedUserId: params.userId,
      context: {
        userId: params.userId,
        documentId,
        filename: safeFilename,
      },
      tags: ["sunodocs", "document", "pdf"],
    });

    // 2. Persist document record; rollback Cloudinary asset on DB failure
    let doc;
    try {
      doc = await documentRepository.createWithQuotaIncrement({
        id: documentId,
        userId: params.userId,
        title: finalTitle,
        originalFilename: safeFilename,
        cloudinaryPublicId: uploaded.publicId,
        cloudinaryResourceType: uploaded.resourceType,
        cloudinaryFormat: uploaded.format || "pdf",
        fileSizeBytes: params.fileBytes.byteLength,
        fileHash,
        pageCount,
        detectedLanguage: codeToPrismaLang(params.language),
      });
    } catch (dbError) {
      await storage
        .delete({
          publicId: uploaded.publicId,
          resourceType: uploaded.resourceType,
          deliveryType: "authenticated",
          expectedUserId: params.userId,
        })
        .catch(() => {
          console.error("[CLEANUP_FAILED] Orphaned Cloudinary asset:", uploaded.publicId);
        });
      throw dbError;
    }

    // 3. Submit async Sarvam Document AI parse jobs in <=20-page batches (never wait for completion)
    try {
      return await this.submitDocAiBatches(
        doc.id,
        params.userId,
        pdfDoc,
        params.fileBytes,
        safeFilename,
        params.language
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to submit document to Sarvam Document AI.";
      return prisma.document.update({
        where: { id: doc.id },
        data: {
          status: "FAILED",
          processingError: msg,
        },
      });
    }
  },

  async submitDocAiBatches(
    documentId: string,
    userId: string,
    pdfDoc: Awaited<ReturnType<typeof inspectPdfBytes>>["document"],
    sourceBytes: Uint8Array,
    safeFilename: string,
    language: LanguageCode
  ) {
    const pagesPerBatch = getSarvamConfig().limits.docAiPagesPerRequest;
    const batches = await splitPdfIntoBatches(pdfDoc, sourceBytes, pagesPerBatch);

    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: "QUEUED",
        processingError: null,
        processingStartedAt: new Date(),
      },
    });

    const submitted: SarvamBatchEntry[] = [];
    for (const batch of batches) {
      const batchName =
        batches.length === 1
          ? safeFilename
          : `batch-${batch.index + 1}-${safeFilename}`;
      const res = await submitDocAiParseJob({
        fileBytes: batch.bytes,
        filename: batchName,
        language,
      });
      submitted.push({
        index: batch.index,
        pageStart: batch.pageStart,
        pageEnd: batch.pageEnd,
        jobId: res.jobId,
        status: res.status,
      });
    }

    const meta: SarvamBatchMeta = {
      batches: submitted,
      pagesPerBatch,
      submittedAt: new Date().toISOString(),
    };

    return prisma.document.update({
      where: { id: documentId },
      data: {
        status: "PROCESSING",
        sarvamJobId: submitted[0]?.jobId ?? null,
        sarvamBatchMeta: meta as unknown as Prisma.InputJsonValue,
      },
    });
  },

  async retryProcessing(documentId: string, userId: string) {
    const doc = await documentRepository.findByIdForUser(documentId, userId);
    if (!doc) throw Errors.notFound("Document not found.");

    if (doc.status === "COMPLETED") {
      return doc;
    }

    // Download original PDF bytes from Cloudinary authenticated stream
    const streamRes = await storage.downloadStream({
      publicId: doc.cloudinaryPublicId,
      resourceType: doc.cloudinaryResourceType as "raw" | "image" | "video",
      format: doc.cloudinaryFormat,
      deliveryType: "authenticated",
      expectedUserId: userId,
    });

    const reader = streamRes.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const pdfBytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      pdfBytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const { document: pdfDoc } = await inspectPdfBytes(pdfBytes);
    return this.submitDocAiBatches(
      doc.id,
      userId,
      pdfDoc,
      pdfBytes,
      doc.originalFilename,
      prismaLangToCode(doc.detectedLanguage)
    );
  },

  /**
   * Controlled idempotent polling endpoint handler:
   * checks active Sarvam Document AI jobs and persists extracted pages when terminal.
   */
  async pollAndSyncStatus(documentId: string, userId: string): Promise<DocumentSyncStatus> {
    return syncOnce(`${userId}:${documentId}`, () => this.syncStatus(documentId, userId));
  },

  async syncStatus(documentId: string, userId: string): Promise<DocumentSyncStatus> {
    const doc = await prisma.document.findFirst({
      where: { id: documentId, userId },
      include: { _count: { select: { pages: true } } },
    });
    if (!doc) throw Errors.notFound("Document not found.");

    if (doc.status === "COMPLETED" || doc.status === "FAILED") {
      return {
        id: doc.id,
        status: doc.status,
        pageCount: doc.pageCount,
        extractedPagesCount: doc._count.pages,
        processingError: doc.processingError,
        processedAt: doc.processedAt,
      };
    }

    const meta = parseBatchMeta(doc.sarvamBatchMeta);
    if (!meta || meta.batches.length === 0) {
      return {
        id: doc.id,
        status: doc.status,
        pageCount: doc.pageCount,
        extractedPagesCount: doc._count.pages,
        processingError: doc.processingError,
        processedAt: doc.processedAt,
      };
    }

    // Poll only non-terminal batches
    const updatedBatches: SarvamBatchEntry[] = [];
    let anyActive = false;
    let succeededCount = 0;
    let failedCount = 0;
    let firstError: string | null = null;

    const polledBatches = await mapConcurrent(meta.batches, 2, async batch => {
      if (["completed", "partially_completed", "failed", "rejected"].includes(batch.status.toLowerCase())) return batch;
      const polled = await getDocAiJobStatus(batch.jobId);
      return { ...batch, status: polled.status, errorMessage: polled.errorMessage };
    });
    for (const batch of polledBatches) {
      const lower = batch.status.toLowerCase();
      if (
        lower === "completed" ||
        lower === "partially_completed" ||
        lower === "failed" ||
        lower === "rejected"
      ) {
        updatedBatches.push(batch);
        if (lower === "completed" || lower === "partially_completed") {
          succeededCount++;
        } else {
          failedCount++;
          firstError ??= batch.errorMessage ?? "Document AI parsing failed.";
        }
        continue;
      }

      const polled = batch;
      const next: SarvamBatchEntry = {
        ...batch,
        status: polled.status,
        errorMessage: polled.errorMessage,
      };
      updatedBatches.push(next);

      if (
        polled.status === "completed" ||
        polled.status === "partially_completed"
      ) {
        succeededCount++;
      } else if (polled.status === "failed" || polled.status === "rejected") {
        failedCount++;
        firstError ??= polled.errorMessage ?? "Document AI parsing failed.";
      } else {
        anyActive = true;
      }
    }

    const nextMeta: SarvamBatchMeta = { ...meta, batches: updatedBatches };

    if (anyActive) {
      await prisma.document.update({
        where: { id: doc.id },
        data: {
          status: "PROCESSING",
          sarvamBatchMeta: nextMeta as unknown as Prisma.InputJsonValue,
        },
      });
      return {
        id: doc.id,
        status: "PROCESSING" as const,
        pageCount: doc.pageCount,
        extractedPagesCount: doc._count.pages,
        processingError: null,
        processedAt: null,
        batchesCompleted: succeededCount,
        batchesTotal: updatedBatches.length,
      };
    }

    // All batches reached terminal state
    if (succeededCount === 0) {
      const errMsg =
        firstError ?? "Sarvam Document AI failed to extract pages from this PDF.";
      await prisma.document.update({
        where: { id: doc.id },
        data: {
          status: "FAILED",
          processingError: errMsg,
          sarvamBatchMeta: nextMeta as unknown as Prisma.InputJsonValue,
        },
      });
      await prisma.notification.create({
        data: {
          userId,
          type: "DOCUMENT_FAILED",
          title: "Document processing failed",
          body: `"${doc.title}" could not be processed: ${errMsg}`,
          href: `/dashboard/library`,
        },
      });
      return {
        id: doc.id,
        status: "FAILED" as const,
        pageCount: doc.pageCount,
        extractedPagesCount: 0,
        processingError: errMsg,
        processedAt: null,
      };
    }

    // Fetch results for all succeeded batches and save idempotently
    const succeeded = updatedBatches.filter(batch => ["completed", "partially_completed"].includes(batch.status.toLowerCase()));
    const allPages = (await mapConcurrent(succeeded, 2, async batch => {
        const results = await getDocAiJobResults(batch.jobId);
        return extractPagesFromDocAiResults(
          results,
          batch.pageStart - 1
        );
    })).flat();

    const hasAnyText = allPages.some((p) => p.content.trim().length > 0);
    if (!hasAnyText) {
      const errMsg =
        "No extractable text was found in this PDF. Try a clearer scan or a text-based PDF.";
      await prisma.document.update({
        where: { id: doc.id },
        data: {
          status: "FAILED",
          processingError: errMsg,
          sarvamBatchMeta: nextMeta as unknown as Prisma.InputJsonValue,
        },
      });
      return {
        id: doc.id,
        status: "FAILED" as const,
        pageCount: doc.pageCount,
        extractedPagesCount: 0,
        processingError: errMsg,
        processedAt: null,
      };
    }

    allPages.sort((a, b) => a.pageNumber - b.pageNumber);
    const completed = await documentRepository.saveExtractedPagesAndComplete(
      doc.id,
      userId,
      doc.title,
      allPages,
      nextMeta as unknown as Prisma.InputJsonValue
    );

    // Index page-aware chunks + pgvector embeddings (FTS fallback handled inside)
    try {
      await indexDocumentChunks(completed.id);
    } catch (indexErr) {
      console.error(
        "[POST_EXTRACT_INDEX_WARN]",
        indexErr instanceof Error ? indexErr.message : indexErr
      );
    }

    return {
      id: completed.id,
      status: completed.status,
      pageCount: completed.pageCount,
      extractedPagesCount: allPages.length,
      processingError: failedCount > 0
        ? `${failedCount} batch(es) failed partially; extracted pages are available.`
        : null,
      processedAt: completed.processedAt,
    };
  },

  async deleteDocument(documentId: string, userId: string) {
    const deletedDoc = await documentRepository.deleteWithAssetsAndQuota(
      documentId,
      userId
    );
    if (!deletedDoc) {
      throw Errors.notFound("Document not found or you do not have access.");
    }

    const assetsToDelete: DeleteAssetInput[] = [
      {
        publicId: deletedDoc.cloudinaryPublicId,
        resourceType: deletedDoc.cloudinaryResourceType as
          | "raw"
          | "image"
          | "video",
        deliveryType: "authenticated",
        expectedUserId: userId,
      },
    ];

    if (deletedDoc.thumbnailPublicId) {
      assetsToDelete.push({
        publicId: deletedDoc.thumbnailPublicId,
        resourceType:
          (deletedDoc.thumbnailResourceType as "image" | "raw" | "video") ??
          "image",
        deliveryType: "authenticated",
        expectedUserId: userId,
      });
    }

    for (const audio of deletedDoc.audioAssets) {
      if (audio.cloudinaryPublicId) {
        assetsToDelete.push({
          publicId: audio.cloudinaryPublicId,
          resourceType:
            (audio.cloudinaryResourceType as "video" | "raw" | "image") ??
            "video",
          deliveryType: "authenticated",
          expectedUserId: userId,
        });
      }
    }

    const cleanup = await storage.deleteBatch(assetsToDelete);
    if (cleanup.failedAssets.length > 0) {
      console.error(
        "[PARTIAL_STORAGE_CLEANUP]",
        JSON.stringify(cleanup.failedAssets)
      );
    }

    return {
      id: deletedDoc.id,
      deleted: true,
      storageDeletedCount: cleanup.deletedPublicIds.length,
      storageFailedCount: cleanup.failedAssets.length,
    };
  },
};
