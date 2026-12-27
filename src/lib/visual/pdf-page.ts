import { PDFDocument } from "pdf-lib";

/** Isolates one original page for vision while retaining its content and geometry. */
export async function slicePdfPage(pdf: PDFDocument, pageNumber: number, maxBytes = 8 * 1024 * 1024): Promise<Uint8Array> {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.getPageCount()) {
    throw new RangeError("Page number is outside the PDF.");
  }
  const single = await PDFDocument.create();
  const [page] = await single.copyPages(pdf, [pageNumber - 1]);
  single.addPage(page);
  const bytes = await single.save();
  if (bytes.byteLength > maxBytes) throw new Error("Visual page exceeds the processing size limit.");
  return bytes;
}
