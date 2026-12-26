import { NextResponse } from "next/server";
import { assertDocumentOwnership, requireApiSession } from "@/lib/auth/session";
import { apiSuccess, handleApiError } from "@/lib/errors/api-response";
import { storage } from "@/lib/storage";

/**
 * Authenticated PDF delivery endpoint.
 * - Default mode: streams the private authenticated Cloudinary PDF through the server
 *   with HTTP `Range` pass-through so expired signed URLs are transparent and no
 *   Cloudinary URL leaks to the browser.
 * - `?mode=signed`: returns a fresh short-lived expiring signed URL JSON.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { documentId } = await context.params;
    const doc = await assertDocumentOwnership(documentId, user.id);

    const { searchParams } = new URL(request.url);
    const resourceType = doc.cloudinaryResourceType as
      | "raw"
      | "image"
      | "video";

    if (searchParams.get("mode") === "signed") {
      const signed = storage.getSignedUrl({
        publicId: doc.cloudinaryPublicId,
        resourceType,
        format: doc.cloudinaryFormat,
        deliveryType: "authenticated",
        expectedUserId: user.id,
        expiresInSeconds: 600,
        attachment: false,
      });
      return apiSuccess(signed);
    }

    const range = request.headers.get("range") ?? undefined;
    const streamRes = await storage.downloadStream({
      publicId: doc.cloudinaryPublicId,
      resourceType,
      format: doc.cloudinaryFormat,
      deliveryType: "authenticated",
      expectedUserId: user.id,
      range,
    });

    const headers = new Headers();
    headers.set("Content-Type", "application/pdf");
    headers.set("Content-Disposition", `inline; filename="${doc.originalFilename}"`);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "private, max-age=300");
    if (streamRes.contentLength !== undefined) {
      headers.set("Content-Length", String(streamRes.contentLength));
    }
    if (streamRes.contentRange) {
      headers.set("Content-Range", streamRes.contentRange);
    }

    return new NextResponse(streamRes.body, {
      status: streamRes.contentRange ? 206 : 200,
      headers,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
