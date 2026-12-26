export type StorageErrorCode =
  | "NOT_CONFIGURED"
  | "AUTH_FAILED"
  | "INVALID_PUBLIC_ID"
  | "ACCESS_DENIED"
  | "NOT_FOUND"
  | "INVALID_FILE_TYPE"
  | "FILE_TOO_LARGE"
  | "UPLOAD_FAILED"
  | "DOWNLOAD_FAILED"
  | "DELETE_FAILED"
  | "SIGN_URL_FAILED"
  | "TIMEOUT"
  | "PROVIDER_ERROR";

export class StorageError extends Error {
  public readonly code: StorageErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly publicId?: string;

  constructor(
    code: StorageErrorCode,
    message: string,
    options?: {
      statusCode?: number;
      retryable?: boolean;
      publicId?: string;
      cause?: unknown;
    }
  ) {
    super(message, { cause: options?.cause });
    this.name = "StorageError";
    this.code = code;
    this.statusCode = options?.statusCode ?? 500;
    this.retryable = options?.retryable ?? false;
    this.publicId = options?.publicId;
  }
}

export function isCloudinaryNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    http_code?: number;
    message?: string;
    error?: { http_code?: number; message?: string };
  };
  const httpCode = err.http_code ?? err.error?.http_code;
  const message = (err.message ?? err.error?.message ?? "").toLowerCase();
  return httpCode === 404 || message.includes("not found");
}

export function classifyCloudinaryError(
  error: unknown,
  fallbackCode: StorageErrorCode,
  fallbackMessage: string,
  publicId?: string
): StorageError {
  if (error instanceof StorageError) return error;

  const err =
    error && typeof error === "object"
      ? (error as {
          http_code?: number;
          name?: string;
          message?: string;
          error?: { http_code?: number; message?: string };
        })
      : undefined;

  const httpCode = err?.http_code ?? err?.error?.http_code;
  const name = err?.name ?? "";

  if (httpCode === 401 || httpCode === 403) {
    return new StorageError(
      "AUTH_FAILED",
      "Cloudinary authentication failed. Verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
      { statusCode: httpCode, retryable: false, publicId, cause: error }
    );
  }
  if (isCloudinaryNotFoundError(error)) {
    return new StorageError(
      "NOT_FOUND",
      "Stored asset was not found in Cloudinary.",
      { statusCode: 404, retryable: false, publicId, cause: error }
    );
  }
  if (httpCode === 420 || httpCode === 429) {
    return new StorageError(
      "PROVIDER_ERROR",
      "Cloudinary rate limit reached. Please retry shortly.",
      { statusCode: 429, retryable: true, publicId, cause: error }
    );
  }
  if (name === "AbortError" || httpCode === 499 || httpCode === 504) {
    return new StorageError(
      "TIMEOUT",
      "Cloudinary request timed out.",
      { statusCode: 504, retryable: true, publicId, cause: error }
    );
  }
  return new StorageError(fallbackCode, fallbackMessage, {
    statusCode: httpCode && httpCode >= 400 ? httpCode : 502,
    retryable: !httpCode || httpCode >= 500,
    publicId,
    cause: error,
  });
}

export function normalizePublicId(rawPublicId: string): string {
  const id = rawPublicId.trim().replace(/^\/+/, "");
  if (
    !id ||
    id.includes("..") ||
    id.includes("\\") ||
    id.includes("\0") ||
    id.length > 512
  ) {
    throw new StorageError(
      "INVALID_PUBLIC_ID",
      "Invalid Cloudinary public ID.",
      { statusCode: 400 }
    );
  }
  return id;
}

/**
 * Defense-in-depth prefix guard. Always verify DB ownership separately;
 * this ensures an authenticated user can never access or delete outside their folder.
 */
export function assertPublicIdBelongsToUser(
  rawPublicId: string,
  userId: string
): string {
  const publicId = normalizePublicId(rawPublicId);
  const cleanUser = userId.trim();
  const expectedPrefix = `sunodocs/users/${cleanUser}/`;
  if (!cleanUser || !publicId.startsWith(expectedPrefix)) {
    throw new StorageError(
      "ACCESS_DENIED",
      "Storage asset does not belong to the authenticated user.",
      { statusCode: 403, publicId }
    );
  }
  return publicId;
}
