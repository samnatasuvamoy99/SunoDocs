import { Readable } from "node:stream";
import type { UploadApiResponse } from "cloudinary";
import { getCloudinaryClient } from "./cloudinary-client";
import {
  assertPublicIdBelongsToUser,
  classifyCloudinaryError,
  normalizePublicId,
  StorageError,
} from "./storage-errors";
import type {
  CloudinaryDeliveryType,
  CloudinaryResourceType,
  UploadAssetInput,
  UploadAssetResult,
  UploadLargeFileInput,
} from "./storage-types";

function toUploadResult(
  res: UploadApiResponse,
  fallbackResourceType: CloudinaryResourceType,
  fallbackDeliveryType: CloudinaryDeliveryType,
  fallbackFormat = ""
): UploadAssetResult {
  const resourceType =
    res.resource_type === "raw" ||
    res.resource_type === "image" ||
    res.resource_type === "video"
      ? res.resource_type
      : fallbackResourceType;

  const deliveryType =
    res.type === "authenticated" ||
    res.type === "private" ||
    res.type === "upload"
      ? res.type
      : fallbackDeliveryType;

  const rawDuration = (res as { duration?: unknown }).duration;

  return {
    provider: "CLOUDINARY",
    publicId: res.public_id,
    resourceType,
    deliveryType,
    format: res.format || fallbackFormat,
    bytes: res.bytes ?? 0,
    version: res.version,
    etag: res.etag,
    durationSeconds:
      typeof rawDuration === "number" ? Math.round(rawDuration) : undefined,
  };
}

/**
 * Streams a PDF (`raw`), audio (`video`), or thumbnail (`image`) to Cloudinary
 * using `upload_stream`. Defaults to `authenticated` delivery for privacy.
 */
export async function uploadAsset(
  input: UploadAssetInput
): Promise<UploadAssetResult> {
  const publicId = input.expectedUserId
    ? assertPublicIdBelongsToUser(input.publicId, input.expectedUserId)
    : normalizePublicId(input.publicId);

  const client = getCloudinaryClient();
  const deliveryType = input.deliveryType ?? "authenticated";

  const sanitizedContext = input.context
    ? Object.fromEntries(
        Object.entries(input.context).map(([k, v]) => [
          k.replace(/[^a-zA-Z0-9_-]/g, "_"),
          String(v).replace(/[|=]/g, " ").slice(0, 250),
        ])
      )
    : undefined;

  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = client.uploader.upload_stream(
        {
          public_id: publicId,
          resource_type: input.resourceType,
          type: deliveryType,
          overwrite: input.overwrite ?? true,
          unique_filename: false,
          use_filename: false,
          format: input.resourceType === "raw" ? undefined : input.format,
          context: sanitizedContext,
          tags: input.tags,
        },
        (error, response) => {
          if (error || !response) {
            return reject(
              error ?? new Error("Cloudinary returned an empty upload result.")
            );
          }
          resolve(response);
        }
      );

      if (input.body instanceof Readable) {
        input.body.on("error", reject);
        input.body.pipe(stream);
      } else {
        const buffer = Buffer.isBuffer(input.body)
          ? input.body
          : Buffer.from(
              input.body.buffer,
              input.body.byteOffset,
              input.body.byteLength
            );
        stream.end(buffer);
      }
    });

    return toUploadResult(
      result,
      input.resourceType,
      deliveryType,
      input.format ?? ""
    );
  } catch (error) {
    throw classifyCloudinaryError(
      error,
      "UPLOAD_FAILED",
      "Failed to upload asset to Cloudinary.",
      publicId
    );
  }
}

/**
 * Chunked upload helper for large PDFs or audio files on disk
 * (avoids loading the entire file into Node memory).
 */
export async function uploadLargeAssetFromPath(
  input: UploadLargeFileInput
): Promise<UploadAssetResult> {
  const publicId = input.expectedUserId
    ? assertPublicIdBelongsToUser(input.publicId, input.expectedUserId)
    : normalizePublicId(input.publicId);

  if (!input.filePath?.trim()) {
    throw new StorageError("UPLOAD_FAILED", "A valid file path is required.", {
      statusCode: 400,
      publicId,
    });
  }

  const client = getCloudinaryClient();
  const deliveryType = input.deliveryType ?? "authenticated";

  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      client.uploader.upload_large(
        input.filePath,
        {
          public_id: publicId,
          resource_type: input.resourceType,
          type: deliveryType,
          chunk_size: input.chunkSizeBytes ?? 6_000_000, // 6 MB chunks
          overwrite: input.overwrite ?? true,
          unique_filename: false,
          use_filename: false,
          tags: input.tags,
        },
        (error, response) => {
          if (error || !response) {
            return reject(
              error ??
                new Error("Cloudinary returned an empty large upload result.")
            );
          }
          resolve(response);
        }
      );
    });

    return toUploadResult(result, input.resourceType, deliveryType);
  } catch (error) {
    throw classifyCloudinaryError(
      error,
      "UPLOAD_FAILED",
      "Failed to upload large asset to Cloudinary.",
      publicId
    );
  }
}
