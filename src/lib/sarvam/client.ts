import { getSarvamConfig } from "./config";
import { classifySarvamHttpError, SarvamError } from "./errors";

export interface SarvamRequestOptions {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: BodyInit;
  timeoutMs?: number;
  retries?: number;
}

/**
 * Low-level server-only HTTP client for Sarvam AI APIs.
 * Authenticates via `api-subscription-key`, enforces timeouts, and classifies errors.
 */
export async function sarvamFetch<T>(
  path: string,
  options: SarvamRequestOptions = {}
): Promise<T> {
  const config = getSarvamConfig();

  if (!config.apiKey) {
    throw new SarvamError(
      "NOT_CONFIGURED",
      "SARVAM_API_KEY is not configured on the server.",
      { statusCode: 503, retryable: false }
    );
  }

  const url = `${config.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const method = options.method ?? "GET";
  const timeoutMs = options.timeoutMs ?? 45_000;
  const maxRetries = options.retries ?? (method === "GET" ? 2 : 0);

  let lastError: SarvamError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          "api-subscription-key": config.apiKey,
          ...options.headers,
        },
        body: options.body,
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => "");
        const err = classifySarvamHttpError(response.status, bodyText);
        if (err.retryable && attempt < maxRetries) {
          lastError = err;
          await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
          continue;
        }
        throw err;
      }

      return (await response.json()) as T;
    } catch (error) {
      clearTimeout(timer);

      if (error instanceof SarvamError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        lastError = new SarvamError(
          "TIMEOUT",
          `Sarvam API request timed out after ${timeoutMs}ms.`,
          { statusCode: 504, retryable: method === "GET", cause: error }
        );
      } else {
        lastError = new SarvamError(
          "PROVIDER_ERROR",
          "Network error while contacting Sarvam AI.",
          { statusCode: 502, retryable: method === "GET", cause: error }
        );
      }

      if (lastError.retryable && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw (
    lastError ??
    new SarvamError("PROVIDER_ERROR", "Unexpected Sarvam request failure.")
  );
}
