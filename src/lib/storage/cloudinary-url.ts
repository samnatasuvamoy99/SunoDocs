import { getCloudinaryClient } from "./cloudinary-client";
import {
  assertPublicIdBelongsToUser,
  classifyCloudinaryError,
  normalizePublicId,
} from "./storage-errors";
import type { SignedUrlOptions, SignedUrlResult } from "./storage-types";

const DEFAULT_EXPIRY_SEC = 900; // 15 minutes
const MIN_EXPIRY_SEC = 60;
const MAX_EXPIRY_SEC = 3600; // 1 hour hard ceiling

function clampExpiry(requested?: number): number {
  const value = requested ?? DEFAULT_EXPIRY_SEC;
  return Math.max(MIN_EXPIRY_SEC, Math.min(MAX_EXPIRY_SEC, Math.floor(value)));
}

/**
 * Generates an expiring signed delivery URL for a private/authenticated Cloudinary asset.
 * Callers MUST authenticate the user and verify database ownership first.
 *
 * Uses `private_download_url` so access strictly expires and bypasses public CDN caching.
 * Note: For `raw` assets whose `publicId` already includes `.pdf`, passes `""` as format
 * to avoid double extensions (e.g., `original.pdf.pdf`).
 */
export function getSignedAssetUrl(options: SignedUrlOptions): SignedUrlResult {
  const publicId = options.expectedUserId
    ? assertPublicIdBelongsToUser(options.publicId, options.expectedUserId)
    : normalizePublicId(options.publicId);

  const client = getCloudinaryClient();
  const expiresInSeconds = clampExpiry(options.expiresInSeconds);
  const expiresAtEpoch = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const deliveryType = options.deliveryType ?? "authenticated";

  const cleanFormat = (options.format ?? "").replace(/^\./, "").toLowerCase();
  const formatForSigning =
    options.resourceType === "raw" &&
    cleanFormat &&
    publicId.toLowerCase().endsWith(`.${cleanFormat}`)
      ? ""
      : cleanFormat;

  try {
    const url = client.utils.private_download_url(publicId, formatForSigning, {
      resource_type: options.resourceType,
      type: deliveryType,
      expires_at: expiresAtEpoch,
      attachment: options.attachment ?? false,
    });

    return {
      provider: "CLOUDINARY",
      publicId,
      resourceType: options.resourceType,
      url,
      expiresInSeconds,
      expiresAt: new Date(expiresAtEpoch * 1000).toISOString(),
    };
  } catch (error) {
    throw classifyCloudinaryError(
      error,
      "SIGN_URL_FAILED",
      "Failed to generate signed Cloudinary delivery URL.",
      publicId
    );
  }
}
