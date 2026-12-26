import { getCloudinaryClient } from "./cloudinary-client";
import {
  assertPublicIdBelongsToUser,
  classifyCloudinaryError,
  normalizePublicId,
} from "./storage-errors";
import type {
  BatchDeleteResult,
  DeleteAssetInput,
  DeleteAssetResult,
} from "./storage-types";

/**
 * Deletes a single asset from Cloudinary by publicId and resourceType.
 * Treats already-missing assets gracefully so cleanup operations remain idempotent.
 */
export async function deleteAsset(
  input: DeleteAssetInput
): Promise<DeleteAssetResult> {
  const publicId = input.expectedUserId
    ? assertPublicIdBelongsToUser(input.publicId, input.expectedUserId)
    : normalizePublicId(input.publicId);

  const client = getCloudinaryClient();
  const deliveryType = input.deliveryType ?? "authenticated";

  try {
    const response = (await client.uploader.destroy(publicId, {
      resource_type: input.resourceType,
      type: deliveryType,
      invalidate: input.invalidate ?? true,
    })) as { result?: string };

    if (response.result === "not found") {
      return {
        provider: "CLOUDINARY",
        publicId,
        resourceType: input.resourceType,
        deleted: false,
        alreadyMissing: true,
      };
    }

    return {
      provider: "CLOUDINARY",
      publicId,
      resourceType: input.resourceType,
      deleted: response.result === "ok",
      alreadyMissing: false,
    };
  } catch (error) {
    throw classifyCloudinaryError(
      error,
      "DELETE_FAILED",
      "Failed to delete asset from Cloudinary.",
      publicId
    );
  }
}

/**
 * Deletes multiple document-related assets (PDF `raw`, audio `video`, thumbnail `image`)
 * safely, returning both successes and partial failures for structured cleanup logs.
 */
export async function deleteAssetsBatch(
  assets: DeleteAssetInput[]
): Promise<BatchDeleteResult> {
  const deletedPublicIds: string[] = [];
  const failedAssets: BatchDeleteResult["failedAssets"] = [];

  for (const asset of assets) {
    try {
      const result = await deleteAsset(asset);
      if (result.deleted || result.alreadyMissing) {
        deletedPublicIds.push(result.publicId);
      } else {
        failedAssets.push({
          publicId: asset.publicId,
          resourceType: asset.resourceType,
          message: "Cloudinary did not confirm asset deletion.",
        });
      }
    } catch (error) {
      failedAssets.push({
        publicId: asset.publicId,
        resourceType: asset.resourceType,
        message:
          error instanceof Error ? error.message : "Unknown Cloudinary delete error",
      });
    }
  }

  return {
    provider: "CLOUDINARY",
    deletedPublicIds,
    failedAssets,
  };
}
