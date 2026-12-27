import { getSarvamConfig } from "./config";
import { sarvamFetch } from "./client";
import { SarvamError } from "./errors";
import type { SarvamChatRequest, SarvamChatResponse } from "./types";

interface RawChatCompletionsResponse {
  id?: string;
  model?: string;
  choices?: Array<{
    finish_reason?: string;
    message?: {
      role?: string;
      content?: string;
      reasoning_content?: string;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    completion_tokens_details?: {
      reasoning_tokens?: number;
    };
  };
}

/**
 * Calls Sarvam Chat Completions V2 (`POST /v2/chat/completions`) using `sarvam-105b`.
 * Server-side only.
 */
export async function createSarvamChatCompletion(
  request: SarvamChatRequest,
  options: { timeoutMs?: number; retries?: number; maxAttempts?: number } = {}
): Promise<SarvamChatResponse> {
  const config = getSarvamConfig();
  const model = request.model ?? config.models.chat;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (request.sessionAffinity) {
    headers["x-session-affinity"] = request.sessionAffinity;
  }

  const payload: Record<string, unknown> = {
    model,
    messages: request.messages,
    temperature: request.temperature ?? 0.3,
    max_tokens: request.maxTokens ?? 4096,
    stream: false,
  };
  if (request.reasoningEffort) {
    payload.reasoning_effort = request.reasoningEffort;
  }
  if (request.responseFormat) {
    payload.response_format = request.responseFormat;
  }

  let lastError: SarvamError | null = null;
  const maxAttempts = Math.max(1, Math.min(2, options.maxAttempts ?? 2));
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const raw = await sarvamFetch<RawChatCompletionsResponse>(
        config.endpoints.chatCompletions,
        {
          method: "POST",
          headers,
          timeoutMs: options.timeoutMs ?? config.timeoutsMs.chat,
          retries: options.retries,
          body: JSON.stringify(payload),
        }
      );

      const choice = raw.choices?.[0];
      const content = choice?.message?.content?.trim();
      if (typeof content !== "string" || !content) {
        const reasoningTokens =
          raw.usage?.completion_tokens_details?.reasoning_tokens ?? 0;
        console.warn("[SARVAM_CHAT_EMPTY]", {
          model,
          finishReason: choice?.finish_reason,
          completionTokens: raw.usage?.completion_tokens,
          reasoningTokens,
          attempt: attempt + 1,
        });
        // If reasoning exhausted the token budget, disable reasoning on retry
        if (
          attempt === 0 &&
          choice?.finish_reason === "length" &&
          reasoningTokens > 0
        ) {
          payload.reasoning_effort = "none";
        }
        lastError = new SarvamError(
          "INVALID_RESPONSE",
          "Sarvam chat completion returned an empty or truncated response.",
          { retryable: true }
        );
        if (attempt + 1 < maxAttempts) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        throw lastError;
      }

      return {
        id: raw.id ?? "",
        model: raw.model ?? model,
        content,
        usage: raw.usage
          ? {
              promptTokens: raw.usage.prompt_tokens ?? 0,
              completionTokens: raw.usage.completion_tokens ?? 0,
              totalTokens: raw.usage.total_tokens ?? 0,
            }
          : undefined,
      };
    } catch (error) {
      if (error instanceof SarvamError && error.retryable && attempt + 1 < maxAttempts) {
        lastError = error;
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }
      throw error;
    }
  }

  throw (
    lastError ??
    new SarvamError("PROVIDER_ERROR", "Sarvam chat completion failed.")
  );
}
