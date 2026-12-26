import { requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { AppError, Errors } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/rate-limit/limiter";
import { LIMITS } from "@/constants";
import { formatBytes } from "@/lib/utils/format";
import { documentService } from "@/services/document.service";
import type { LanguageCode } from "@/types";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const user = await requireApiSession(request);
    enforceRateLimit("upload", user.id);

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw Errors.validation("Please select a PDF file to upload.");
    }

    // Reject oversized PDFs BEFORE reading into server memory
    const maxBytes = LIMITS.MAX_UPLOAD_MB * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new AppError(
        "FILE_TOO_LARGE",
        `This PDF is ${formatBytes(file.size)}, which exceeds the ${LIMITS.MAX_UPLOAD_MB} MB upload limit. Compress it to under ${LIMITS.MAX_UPLOAD_MB} MB using iLovePDF (ilovepdf.com/compress_pdf), Smallpdf (smallpdf.com/compress-pdf), or Adobe Acrobat Online, then upload again.`,
        413
      );
    }

    const titleRaw = formData.get("title");
    const langRaw = formData.get("language");
    const language: LanguageCode =
      langRaw === "bn-IN" || langRaw === "hi-IN" || langRaw === "en-IN"
        ? langRaw
        : user.languageCode;

    const arrayBuffer = await file.arrayBuffer();
    const fileBytes = new Uint8Array(arrayBuffer);

    const document = await documentService.uploadAndQueue({
      userId: user.id,
      fileBytes,
      originalFilename: file.name || "document.pdf",
      mimeType: file.type || "application/pdf",
      title: typeof titleRaw === "string" ? titleRaw : undefined,
      language,
    });

    return apiSuccess(document, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
