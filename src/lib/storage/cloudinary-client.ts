import { v2 as cloudinary } from "cloudinary";
import { classifyCloudinaryError, StorageError } from "./storage-errors";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

declare global {
  var __sunodocsCloudinaryConfiguredKey: string | undefined;
}

/**
 * Reads and validates server-side Cloudinary credentials.
 * Never logs or exposes credentials to client bundles.
 */
export function getCloudinaryConfig(): CloudinaryConfig {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() ?? "";
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() ?? "";

  const missing: string[] = [];
  if (!cloudName) missing.push("CLOUDINARY_CLOUD_NAME");
  if (!apiKey) missing.push("CLOUDINARY_API_KEY");
  if (!apiSecret) missing.push("CLOUDINARY_API_SECRET");

  if (missing.length > 0) {
    throw new StorageError(
      "NOT_CONFIGURED",
      `Cloudinary is not configured. Missing environment variable(s): ${missing.join(", ")}.`,
      { statusCode: 503, retryable: false }
    );
  }

  return { cloudName, apiKey, apiSecret };
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

/**
 * Returns the configured reusable Cloudinary v2 SDK instance.
 */
export function getCloudinaryClient(): typeof cloudinary {
  const config = getCloudinaryConfig();
  const signature = `${config.cloudName}:${config.apiKey}`;

  if (globalThis.__sunodocsCloudinaryConfiguredKey !== signature) {
    cloudinary.config({
      cloud_name: config.cloudName,
      api_key: config.apiKey,
      api_secret: config.apiSecret,
      secure: true,
    });
    globalThis.__sunodocsCloudinaryConfiguredKey = signature;
  }

  return cloudinary;
}

/**
 * Verifies Cloudinary connectivity & credentials using the Admin ping API.
 */
export async function pingCloudinary(): Promise<{ ok: true }> {
  const client = getCloudinaryClient();
  try {
    await client.api.ping();
    return { ok: true };
  } catch (error) {
    throw classifyCloudinaryError(
      error,
      "PROVIDER_ERROR",
      "Failed to connect to Cloudinary."
    );
  }
}
