import { PDFDocument } from "pdf-lib";
import { AppError } from "@/lib/errors/app-error";
import { isValidPdfSignature } from "@/lib/storage";

export interface PdfBatchSlice {
  index: number;
  pageStart: number; // 1-indexed inclusive
  pageEnd: number; // 1-indexed inclusive
  bytes: Uint8Array;
}

export interface InspectedPdf {
  pageCount: number;
  document: PDFDocument;
}

/**
 * Validates `%PDF-` magic bytes, parses structure, rejects encrypted/corrupted PDFs,
 * and returns the accurate page count.
 */
export async function inspectPdfBytes(bytes: Uint8Array): Promise<InspectedPdf> {
  if (!isValidPdfSignature(bytes)) {
    throw new AppError(
      "INVALID_PDF",
      "The uploaded file is not a valid PDF (missing %PDF- file signature).",
      422
    );
  }

  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const pageCount = doc.getPageCount();
    if (pageCount < 1) {
      throw new AppError(
        "INVALID_PDF",
        "This PDF contains no pages.",
        422
      );
    }
    return { pageCount, document: doc };
  } catch (error) {
    if (error instanceof AppError) throw error;
    const msg = error instanceof Error ? error.message.toLowerCase() : "";
    if (msg.includes("encrypt")) {
      throw new AppError(
        "ENCRYPTED_PDF",
        "Password-protected PDFs are not supported yet. Please upload an unlocked copy.",
        422
      );
    }
    throw new AppError(
      "CORRUPTED_PDF",
      "Could not parse this PDF. The file may be corrupted.",
      422
    );
  }
}

/**
 * Splits a PDF into contiguous batches respecting Sarvam Document AI's
 * 20-page-per-request Parse limit.
 */
export async function splitPdfIntoBatches(
  sourceDoc: PDFDocument,
  sourceBytes: Uint8Array,
  pagesPerBatch = 20
): Promise<PdfBatchSlice[]> {
  const totalPages = sourceDoc.getPageCount();
  const safeBatchSize = Math.max(1, Math.min(20, Math.floor(pagesPerBatch)));

  if (totalPages <= safeBatchSize) {
    return [
      {
        index: 0,
        pageStart: 1,
        pageEnd: totalPages,
        bytes: sourceBytes,
      },
    ];
  }

  const slices: PdfBatchSlice[] = [];
  let index = 0;

  for (let start = 0; start < totalPages; start += safeBatchSize) {
    const endExclusive = Math.min(totalPages, start + safeBatchSize);
    const pageIndices: number[] = [];
    for (let i = start; i < endExclusive; i++) {
      pageIndices.push(i);
    }

    const batchDoc = await PDFDocument.create();
    const copied = await batchDoc.copyPages(sourceDoc, pageIndices);
    for (const page of copied) {
      batchDoc.addPage(page);
    }
    const batchBytes = await batchDoc.save();

    slices.push({
      index,
      pageStart: start + 1,
      pageEnd: endExclusive,
      bytes: batchBytes,
    });
    index++;
  }

  return slices;
}
