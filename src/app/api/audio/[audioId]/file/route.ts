import { NextResponse } from "next/server";
import { assertAudioOwnership, requireApiSession } from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors/api-response";
import { Errors } from "@/lib/errors/app-error";
import { storage } from "@/lib/storage";

/**
 * Authenticated audio streaming proxy with HTTP `Range` support.
 * Expired Cloudinary signed URLs are refreshed transparently on every request.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ audioId: string }> }
) {
  try {
    const user = await requireApiSession(request);
    const { audioId } = await context.params;
    const asset = await assertAudioOwnership(audioId, user.id);

    if (!asset.cloudinaryPublicId) {
      throw Errors.notFound("Audio file is not available.");
    }

    const { searchParams } = new URL(request.url);
    const isDownload = searchParams.get("mode") === "download";
    const range = request.headers.get("range") ?? undefined;

    const streamRes = await storage.downloadStream({
      publicId: asset.cloudinaryPublicId,
      resourceType:
        (asset.cloudinaryResourceType as "video" | "raw" | "image") ?? "video",
      format: asset.cloudinaryFormat ?? "wav",
      deliveryType: "authenticated",
      expectedUserId: user.id,
      range,
    });

    const ext = asset.cloudinaryFormat ?? "wav";
    const headers = new Headers();
    headers.set("Content-Type", asset.mimeType || "audio/wav");
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "private, max-age=86400, immutable");
    headers.set(
      "Content-Disposition",
      `${isDownload ? "attachment" : "inline"}; filename="sunodocs-audio-${asset.id}.${ext}"`
    );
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
