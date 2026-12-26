export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    details?: unknown
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export const Errors = {
  unauthorized: (msg = "Authentication required.") =>
    new AppError("UNAUTHORIZED", msg, 401),
  forbidden: (msg = "You do not have access to this resource.") =>
    new AppError("FORBIDDEN", msg, 403),
  notFound: (msg = "Resource not found.") =>
    new AppError("NOT_FOUND", msg, 404),
  validation: (msg: string, details?: unknown) =>
    new AppError("VALIDATION_ERROR", msg, 422, details),
  rateLimited: (msg = "Too many requests. Please slow down.") =>
    new AppError("RATE_LIMITED", msg, 429),
  serviceUnavailable: (msg: string) =>
    new AppError("SERVICE_UNAVAILABLE", msg, 503),
} as const;
