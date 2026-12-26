export type SarvamErrorCode =
  | "NOT_CONFIGURED"
  | "AUTH_FAILED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "BAD_REQUEST"
  | "PROVIDER_ERROR"
  | "INVALID_RESPONSE";

export class SarvamError extends Error {
  public readonly code: SarvamErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly details?: unknown;

  constructor(
    code: SarvamErrorCode,
    message: string,
    options?: {
      statusCode?: number;
      retryable?: boolean;
      details?: unknown;
      cause?: unknown;
    }
  ) {
    super(message, { cause: options?.cause });
    this.name = "SarvamError";
    this.code = code;
    this.statusCode = options?.statusCode ?? 502;
    this.retryable = options?.retryable ?? false;
    this.details = options?.details;
  }
}

export function classifySarvamHttpError(
  status: number,
  bodyText: string
): SarvamError {
  if (status === 401 || status === 403) {
    return new SarvamError(
      "AUTH_FAILED",
      "Sarvam API authentication failed. Check SARVAM_API_KEY.",
      { statusCode: status, retryable: false, details: bodyText }
    );
  }
  if (status === 429) {
    return new SarvamError(
      "RATE_LIMITED",
      "Sarvam API rate limit reached. Please retry shortly.",
      { statusCode: 429, retryable: true, details: bodyText }
    );
  }
  if (status >= 400 && status < 500) {
    return new SarvamError(
      "BAD_REQUEST",
      `Sarvam API rejected the request (${status}).`,
      { statusCode: status, retryable: false, details: bodyText }
    );
  }
  return new SarvamError(
    "PROVIDER_ERROR",
    `Sarvam API error (${status}).`,
    { statusCode: status, retryable: status >= 500, details: bodyText }
  );
}
