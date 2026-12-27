import { AppError } from "@/lib/errors/app-error";

export const DEFAULT_GEMINI_MODEL_CHAIN = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3-flash-preview",
  "gemini-3.5-flash",
] as const;

export interface GeminiAttemptLog {
  model: string;
  status: number | "TIMEOUT" | "NETWORK_ERROR";
  reason: string;
  durationMs: number;
}

export interface GeminiCallResult<T> {
  data: T;
  modelUsed: string;
  fellBack: boolean;
  attempts: GeminiAttemptLog[];
}

export function getGeminiApiKey(): string {
  const raw = process.env.GEMINI_API_KEY?.trim() ?? "";
  return raw.replace(/^["']|["']$/g, "").trim();
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey().length > 0;
}

/**
 * Builds the ordered, deduplicated Gemini model fallback chain from env vars:
 * 1. `GEMINI_MODEL` (primary)
 * 2. `GEMINI_FALLBACK_MODELS` (comma-separated)
 * 3. `DEFAULT_GEMINI_MODEL_CHAIN`
 */
export function getGeminiModelChain(): string[] {
  const primary = (process.env.GEMINI_MODEL ?? "")
    .replace(/^["']|["']$/g, "")
    .trim();
  const extraRaw = (process.env.GEMINI_FALLBACK_MODELS ?? "")
    .replace(/^["']|["']$/g, "")
    .trim();
  const extra = extraRaw
    ? extraRaw
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean)
    : [];

  const combined = [primary, ...extra, ...DEFAULT_GEMINI_MODEL_CHAIN].filter(Boolean);
  return Array.from(new Set(combined));
}

/**
 * Determines whether an HTTP error warrants rotating to the next Gemini model.
 * - 429 (busy/rate-limited/quota), 503 (overloaded), 500/502/504 (transient), 404 (unavailable model) -> YES
 * - 401/403 (bad API key), 400 (malformed payload) -> NO
 */
export function shouldRotateGeminiModel(status: number): boolean {
  return (
    status === 429 ||
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === 404
  );
}

/**
 * Calls Gemini `generateContent` with automatic model rotation when a model is busy or unavailable.
 * Server-side only; never logs API keys or user prompts.
 */
export async function callGeminiWithFallback<T>(params: {
  body: Record<string, unknown>;
  timeoutMs?: number;
  totalTimeoutMs?: number;
  models?: string[];
}): Promise<GeminiCallResult<T>> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AppError(
      "GEMINI_NOT_CONFIGURED",
      "GEMINI_API_KEY is not configured on the server.",
      503
    );
  }

  const chain = [...new Set(params.models?.length ? params.models : getGeminiModelChain())];
  const timeoutMs = params.timeoutMs ?? 30_000;
  const deadline = params.totalTimeoutMs === undefined ? Infinity : Date.now() + params.totalTimeoutMs;
  const attempts: GeminiAttemptLog[] = [];

  for (let i = 0; i < chain.length; i++) {
    const model = chain[i];
    const started = Date.now();
    const remainingMs = deadline - started;
    if (remainingMs <= 0) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, remainingMs));

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(params.body),
      });
      const durationMs = Date.now() - started;

      if (res.ok) {
        const data = (await res.json()) as T;
        if (attempts.length > 0) {
          console.info("[GEMINI_MODEL_FALLBACK_OK]", {
            modelUsed: model,
            previousAttempts: attempts,
          });
        }
        return {
          data,
          modelUsed: model,
          fellBack: attempts.length > 0,
          attempts,
        };
      }

      const reason =
        res.status === 429
          ? "rate_limited_or_busy"
          : res.status === 503
            ? "overloaded"
            : res.status === 404
              ? "model_unavailable"
              : `http_${res.status}`;

      attempts.push({ model, status: res.status, reason, durationMs });

      if (!shouldRotateGeminiModel(res.status)) {
        const code =
          res.status === 401 || res.status === 403
            ? "GEMINI_AUTH_FAILED"
            : "GEMINI_BAD_REQUEST";
        throw new AppError(
          code,
          res.status === 401 || res.status === 403
            ? "Gemini API authentication failed. Check GEMINI_API_KEY."
            : `Gemini rejected the request (${res.status}).`,
          res.status
        );
      }

      console.warn("[GEMINI_MODEL_ROTATE]", { model, status: res.status, reason, next: chain[i + 1] ?? null });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof AppError) throw err;

      const durationMs = Date.now() - started;
      const isTimeout = err instanceof Error && err.name === "AbortError";
      attempts.push({
        model,
        status: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        reason: isTimeout ? "timeout" : "network_error",
        durationMs,
      });
      console.warn("[GEMINI_MODEL_ROTATE]", {
        model,
        status: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        next: chain[i + 1] ?? null,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  const summary = attempts.map((a) => `${a.model}:${a.status}`).join(", ");
  throw new AppError(
    "GEMINI_ALL_MODELS_BUSY",
    `All configured Gemini models are currently busy or unavailable (${summary}). Please try again shortly.`,
    503
  );
}
