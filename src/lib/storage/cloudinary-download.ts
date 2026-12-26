import { getCloudinaryClient } from "./cloudinary-client";
import { getSignedAssetUrl } from "./cloudinary-url";
import {
  assertPublicIdBelongsToUser,
  classifyCloudinaryError,
  isCloudinaryNotFoundError,
  normalizePublicId,
  StorageError,
} from "./storage-errors";
import type {
  CloudinaryDeliveryType,
  CloudinaryResourceType,
  DownloadAssetResult,
  StorageAssetInfo,
} from "./storage-types";

function resolvePublicId(rawPublicId: string, expectedUserId?: string): string {
  return expectedUserId
    ? assertPublicIdBelongsToUser(rawPublicId, expectedUserId)
    : normalizePublicId(rawPublicId);
}

/**
 * Inspects metadata for a stored Cloudinary asset without downloading bytes.
 * Returns null if the asset does not exist.
 */
export async function getAssetInfo(params: {
  publicId: string;
  resourceType: CloudinaryResourceType;
  deliveryType?: CloudinaryDeliveryType;
  expectedUserId?: string;
}): Promise<StorageAssetInfo | null> {
  const publicId = resolvePublicId(params.publicId, params.expectedUserId);
  const client = getCloudinaryClient();
  const deliveryType = params.deliveryType ?? "authenticated";

  try {
    const resource = (await client.api.resource(publicId, {
      resource_type: params.resourceType,
      type: deliveryType,
    })) as {
      public_id: string;
      resource_type: CloudinaryResourceType;
      type: CloudinaryDeliveryType;
      format?: string;
      bytes?: number;
      version?: number;
      etag?: string;
      created_at?: string;
    };

    return {
      provider: "CLOUDINARY",
      publicId: resource.public_id,
      resourceType: resource.resource_type,
      deliveryType: resource.type,
      format: resource.format,
      bytes: resource.bytes,
      version: resource.version,
      etag: resource.etag,
      createdAt: resource.created_at,
    };
  } catch (error) {
    if (isCloudinaryNotFoundError(error)) return null;
    throw classifyCloudinaryError(
      error,
      "DOWNLOAD_FAILED",
      "Failed to retrieve Cloudinary asset metadata.",
      publicId
    );
  }
}

/**
 * Streams a private/authenticated asset from Cloudinary via a short-lived signed URL.
 * Supports optional HTTP `Range` pass-through for PDF.js progressive page loading.
 */
export async function downloadAssetStream(params: {
  publicId: string;
  resourceType: CloudinaryResourceType;
  format?: string;
  deliveryType?: CloudinaryDeliveryType;
  expectedUserId?: string;
  range?: string;
  timeoutMs?: number;
}): Promise<DownloadAssetResult> {
  const signed = getSignedAssetUrl({
    publicId: params.publicId,
    resourceType: params.resourceType,
    format: params.format,
    deliveryType: params.deliveryType,
    expectedUserId: params.expectedUserId,
    expiresInSeconds: 120,
    attachment: false,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 30_000);

  try {
    const headers: Record<string, string> = {};
    if (params.range) headers.Range = params.range;

    const response = await fetch(signed.url, {
      method: "GET",
      headers,
      signal: controller.signal,
      cache: "no-store",
    });

    clearTimeout(timer);

    if (response.status === 404) {
      throw new StorageError(
        "NOT_FOUND",
        "Stored asset was not found in Cloudinary.",
        { statusCode: 404, publicId: signed.publicId }
      );
    }

    if (!response.ok || !response.body) {
      throw new StorageError(
        "DOWNLOAD_FAILED",
        `Cloudinary asset stream failed (${response.status}).`,
        {
          statusCode: response.status === 401 || response.status === 403 ? response.status : 502,
          retryable: response.status >= 500,
          publicId: signed.publicId,
        }
      );
    }

    const contentLengthHeader = response.headers.get("content-length");
    return {
      provider: "CLOUDINARY",
      publicId: signed.publicId,
      resourceType: signed.resourceType,
      body: response.body,
      contentType:
        response.headers.get("content-type") ?? "application/octet-stream",
      contentLength: contentLengthHeader ? Number(contentLengthHeader) : undefined,
      contentRange: response.headers.get("content-range") ?? undefined,
      etag: response.headers.get("etag")?.replace(/"/g, "") ?? undefined,
    };
  } catch (error) {
    clearTimeout(timer);
    throw classifyCloudinaryError(
      error,
      "DOWNLOAD_FAILED",
      "Failed to stream asset from Cloudinary.",
      signed.publicId
    );
  }
}
