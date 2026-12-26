import type { Readable } from "node:stream";

export type StorageProvider = "CLOUDINARY";

export type CloudinaryResourceType = "raw" | "image" | "video";

export type CloudinaryDeliveryType = "authenticated" | "private" | "upload";

export type UploadBody = Buffer | Uint8Array | Readable;

export interface StorageAssetInfo {
  provider: StorageProvider;
  publicId: string;
  resourceType: CloudinaryResourceType;
  deliveryType: CloudinaryDeliveryType;
  format?: string;
  bytes?: number;
  version?: number;
  etag?: string;
  createdAt?: string;
}

export interface UploadAssetInput {
  publicId: string;
  body: UploadBody;
  resourceType: CloudinaryResourceType;
  deliveryType?: CloudinaryDeliveryType;
  format?: string;
  filename?: string;
  context?: Record<string, string>;
  tags?: string[];
  overwrite?: boolean;
  /** Defense-in-depth prefix guard matching `sunodocs/users/{userId}/` */
  expectedUserId?: string;
}

export interface UploadLargeFileInput {
  publicId: string;
  filePath: string;
  resourceType: CloudinaryResourceType;
  deliveryType?: CloudinaryDeliveryType;
  chunkSizeBytes?: number;
  tags?: string[];
  overwrite?: boolean;
  expectedUserId?: string;
}

export interface UploadAssetResult {
  provider: StorageProvider;
  publicId: string;
  resourceType: CloudinaryResourceType;
  deliveryType: CloudinaryDeliveryType;
  format: string;
  bytes: number;
  version?: number;
  etag?: string;
  durationSeconds?: number;
}

export interface SignedUrlOptions {
  publicId: string;
  resourceType: CloudinaryResourceType;
  format?: string;
  deliveryType?: CloudinaryDeliveryType;
  expiresInSeconds?: number;
  attachment?: boolean;
  /** Defense-in-depth guard: ensures publicId belongs to `sunodocs/users/{userId}/` */
  expectedUserId?: string;
}

export interface SignedUrlResult {
  provider: StorageProvider;
  publicId: string;
  resourceType: CloudinaryResourceType;
  url: string;
  expiresInSeconds: number;
  expiresAt: string;
}

export interface DownloadAssetResult {
  provider: StorageProvider;
  publicId: string;
  resourceType: CloudinaryResourceType;
  body: ReadableStream<Uint8Array>;
  contentType: string;
  contentLength?: number;
  contentRange?: string;
  etag?: string;
}

export interface DeleteAssetInput {
  publicId: string;
  resourceType: CloudinaryResourceType;
  deliveryType?: CloudinaryDeliveryType;
  invalidate?: boolean;
  expectedUserId?: string;
}

export interface DeleteAssetResult {
  provider: StorageProvider;
  publicId: string;
  resourceType: CloudinaryResourceType;
  deleted: boolean;
  alreadyMissing: boolean;
}

export interface BatchDeleteResult {
  provider: StorageProvider;
  deletedPublicIds: string[];
  failedAssets: Array<{
    publicId: string;
    resourceType: CloudinaryResourceType;
    message: string;
  }>;
}

export const CLOUDINARY_ROOT_FOLDER = "sunodocs";
export const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-

export function isValidPdfSignature(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC_BYTES.length) return false;
  for (let i = 0; i < PDF_MAGIC_BYTES.length; i++) {
    if (bytes[i] !== PDF_MAGIC_BYTES[i]) return false;
  }
  return true;
}

export function sanitizePublicIdSegment(segment: string): string {
  return segment
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 120);
}

/**
 * Canonical Cloudinary public ID builders matching SunoDocs folder structure:
 *   sunodocs/users/{userId}/documents/{documentId}/original.pdf
 *   sunodocs/users/{userId}/audio/{audioId}/explanation
 *   sunodocs/users/{userId}/thumbnails/{documentId}/thumbnail
 */
export function buildUserPrefix(userId: string): string {
  return `${CLOUDINARY_ROOT_FOLDER}/users/${sanitizePublicIdSegment(userId)}/`;
}

export function buildDocumentPdfPublicId(
  userId: string,
  documentId: string
): string {
  return `${buildUserPrefix(userId)}documents/${sanitizePublicIdSegment(documentId)}/original.pdf`;
}

export function buildAudioAssetPublicId(
  userId: string,
  audioId: string
): string {
  return `${buildUserPrefix(userId)}audio/${sanitizePublicIdSegment(audioId)}/explanation`;
}

export function buildDocumentThumbnailPublicId(
  userId: string,
  documentId: string
): string {
  return `${buildUserPrefix(userId)}thumbnails/${sanitizePublicIdSegment(documentId)}/thumbnail`;
}
