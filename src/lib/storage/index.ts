/**
 * SunoDocs centralized Cloudinary object storage interface.
 * Application services should import from `@/lib/storage` instead of `cloudinary`.
 */
import {
  getCloudinaryConfig,
  isCloudinaryConfigured,
  pingCloudinary,
} from "./cloudinary-client";
import { uploadAsset, uploadLargeAssetFromPath } from "./cloudinary-upload";
import { downloadAssetStream, getAssetInfo } from "./cloudinary-download";
import { deleteAsset, deleteAssetsBatch } from "./cloudinary-delete";
import { getSignedAssetUrl } from "./cloudinary-url";

export const storage = {
  provider: "CLOUDINARY" as const,
  isConfigured: isCloudinaryConfigured,
  getConfig: getCloudinaryConfig,
  ping: pingCloudinary,
  upload: uploadAsset,
  uploadLargeFromPath: uploadLargeAssetFromPath,
  getInfo: getAssetInfo,
  downloadStream: downloadAssetStream,
  delete: deleteAsset,
  deleteBatch: deleteAssetsBatch,
  getSignedUrl: getSignedAssetUrl,
};

export {
  getCloudinaryConfig,
  isCloudinaryConfigured,
  pingCloudinary,
} from "./cloudinary-client";

export { uploadAsset, uploadLargeAssetFromPath } from "./cloudinary-upload";
export { downloadAssetStream, getAssetInfo } from "./cloudinary-download";
export { deleteAsset, deleteAssetsBatch } from "./cloudinary-delete";
export { getSignedAssetUrl } from "./cloudinary-url";

export {
  StorageError,
  assertPublicIdBelongsToUser,
  classifyCloudinaryError,
  isCloudinaryNotFoundError,
  normalizePublicId,
} from "./storage-errors";

export {
  CLOUDINARY_ROOT_FOLDER,
  PDF_MAGIC_BYTES,
  buildAudioAssetPublicId,
  buildDocumentPdfPublicId,
  buildDocumentThumbnailPublicId,
  buildUserPrefix,
  isValidPdfSignature,
  sanitizePublicIdSegment,
} from "./storage-types";

export type {
  BatchDeleteResult,
  CloudinaryDeliveryType,
  CloudinaryResourceType,
  DeleteAssetInput,
  DeleteAssetResult,
  DownloadAssetResult,
  SignedUrlOptions,
  SignedUrlResult,
  StorageAssetInfo,
  StorageProvider,
  UploadAssetInput,
  UploadAssetResult,
  UploadBody,
  UploadLargeFileInput,
} from "./storage-types";
