import { createSarvamChatCompletion } from "@/lib/sarvam/chat";
import { isSarvamConfigured } from "@/lib/sarvam/config";
import {
  callGeminiWithFallback,
  getGeminiModelChain,
  isGeminiConfigured,
} from "@/lib/gemini/client";
import { AppError } from "@/lib/errors/app-error";
import type { SarvamChatMessage } from "@/lib/sarvam/types";

export interface WebSearchResultItem {
  title: string;
  url: string;
  websiteName: string;
  snippet: string;
  publishedAt?: string;
  qualityType: string;
  wasFullPageRead: boolean;
}

export interface WebSearchProvider {
  readonly name: string;
  search(query: string, maxResults?: number): Promise<WebSearchResultItem[]>;
}

export interface ResearchLLMProvider {
  readonly name: string;
  synthesize(params: {
    messages: SarvamChatMessage[];
    temperature?: number;
    maxTokens?: number;
    jsonMode?: boolean;
    timeoutMs?: number;
  }): Promise<{ content: string; model: string; provider: string; usage?: { promptTokens: number; completionTokens: number; totalTokens: number } }>;
}

function cleanEnv(name: string): string {
  return (process.env[name] ?? "").replace(/^["']|["']$/g, "").trim();
}

export function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}

/**
 * Transparent source-type classification by hostname (no invented numeric trust scores).
 */
export function classifySourceQuality(rawUrl: string): string {
  const host = extractHostname(rawUrl).toLowerCase();
  if (
    host.startsWith("docs.") ||
    host.includes("developer.mozilla.org") ||
    host.includes("postgresql.org") ||
    host.includes("react.dev") ||
    host.includes("nextjs.org") ||
    host.includes("prisma.io") ||
    host.includes("cloudinary.com") ||
    host.includes("sarvam.ai") ||
    host.includes("w3.org") ||
    host.includes("python.org")
  ) {
    return "Official documentation";
  }
  if (
    host.endsWith(".edu") ||
    host.endsWith(".ac.in") ||
    host.includes("arxiv.org") ||
    host.includes("ieee.org") ||
    host.includes("acm.org") ||
    host.includes("scholar.google")
  ) {
    return "Academic or research publication";
  }
  if (
    host.includes("reddit.com") ||
    host.includes("stackoverflow.com") ||
    host.includes("stackexchange.com") ||
    host.includes("quora.com") ||
    host.includes("news.ycombinator.com")
  ) {
    return "Community discussion";
  }
  if (
    host.includes("geeksforgeeks.org") ||
    host.includes("wikipedia.org") ||
    host.includes("khanacademy.org") ||
    host.includes("mit.edu") ||
    host.includes("freecodecamp.org") ||
    host.includes("tutorialspoint.com")
  ) {
    return "Educational resource";
  }
  return "News or general website";
}

export class TavilySearchProvider implements WebSearchProvider {
  readonly name = "tavily";

  constructor(private readonly apiKey: string) {}

  async search(query: string, maxResults = 6): Promise<WebSearchResultItem[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          api_key: this.apiKey,
          query,
          search_depth: "basic",
          max_results: Math.min(10, Math.max(1, maxResults)),
          include_answer: false,
        }),
      });
      if (!res.ok) {
        throw new AppError(
          "SEARCH_PROVIDER_ERROR",
          `Tavily search failed (${res.status}).`,
          res.status === 429 ? 429 : 502
        );
      }
      const data = (await res.json()) as {
        results?: Array<{
          title?: string;
          url?: string;
          content?: string;
          published_date?: string;
        }>;
      };
      return (data.results ?? [])
        .filter((r) => r.url && r.title)
        .map((r) => ({
          title: String(r.title),
          url: String(r.url),
          websiteName: extractHostname(String(r.url)),
          snippet: String(r.content ?? "").slice(0, 1200),
          publishedAt: r.published_date,
          qualityType: classifySourceQuality(String(r.url)),
          wasFullPageRead: false,
        }));
    } finally {
      clearTimeout(timer);
    }
  }
}

export class BraveSearchProvider implements WebSearchProvider {
  readonly name = "brave";

  constructor(private readonly apiKey: string) {}

  async search(query: string, maxResults = 6): Promise<WebSearchResultItem[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const url = new URL("https://api.search.brave.com/res/v1/web/search");
      url.searchParams.set("q", query);
      url.searchParams.set("count", String(Math.min(10, Math.max(1, maxResults))));
      const res = await fetch(url.toString(), {
        headers: {
          Accept: "application/json",
          "X-Subscription-Token": this.apiKey,
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new AppError(
          "SEARCH_PROVIDER_ERROR",
          `Brave Search failed (${res.status}).`,
          res.status === 429 ? 429 : 502
        );
      }
      const data = (await res.json()) as {
        web?: {
          results?: Array<{
            title?: string;
            url?: string;
            description?: string;
            age?: string;
          }>;
        };
      };
      return (data.web?.results ?? [])
        .filter((r) => r.url && r.title)
        .map((r) => ({
          title: String(r.title),
          url: String(r.url),
          websiteName: extractHostname(String(r.url)),
          snippet: String(r.description ?? "").slice(0, 1200),
          publishedAt: r.age,
          qualityType: classifySourceQuality(String(r.url)),
          wasFullPageRead: false,
        }));
    } finally {
      clearTimeout(timer);
    }
  }
}

export class GeminiSearchProvider implements WebSearchProvider {
  readonly name = "gemini-google-search";

  async search(query: string, maxResults = 6): Promise<WebSearchResultItem[]> {
    const result = await callGeminiWithFallback<{
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
    }>({
      timeoutMs: 30_000,
      body: {
        contents: [
          {
            parts: [
              {
                text: `Search the web and list concise factual findings with sources for: ${query}`,
              },
            ],
          },
        ],
        tools: [{ google_search: {} }],
      },
    });

    const candidate = result.data.candidates?.[0];
    const summary =
      candidate?.content?.parts?.map((p) => p.text ?? "").join(" ").trim() ?? "";
    const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];
    return chunks
      .filter((c) => c.web?.uri)
      .slice(0, maxResults)
      .map((c) => {
        const uri = String(c.web!.uri);
        return {
          title: String(c.web?.title || extractHostname(uri)),
          url: uri,
          websiteName: extractHostname(uri),
          snippet:
            summary.slice(0, 500) ||
            `Retrieved via Gemini Google Search (${result.modelUsed}).`,
          qualityType: classifySourceQuality(uri),
          wasFullPageRead: false,
        };
      });
  }
}

export class SarvamResearchProvider implements ResearchLLMProvider {
  readonly name = "sarvam";

  async synthesize(params: {
    messages: SarvamChatMessage[];
    temperature?: number;
    maxTokens?: number;
    jsonMode?: boolean;
    timeoutMs?: number;
  }) {
    const res = await createSarvamChatCompletion({
      messages: params.messages,
      temperature: params.temperature ?? 0.25,
      maxTokens: params.maxTokens ?? 4096,
      reasoningEffort: "none",
      responseFormat: params.jsonMode ? { type: "json_object" } : undefined,
    }, params.timeoutMs === undefined ? {} : { timeoutMs: params.timeoutMs, maxAttempts: 1, retries: 0 });
    return { content: res.content, model: res.model, provider: this.name, usage: res.usage };
  }
}

export class GeminiResearchProvider implements ResearchLLMProvider {
  readonly name = "gemini";

  async synthesize(params: {
    messages: SarvamChatMessage[];
    temperature?: number;
    maxTokens?: number;
    jsonMode?: boolean;
    timeoutMs?: number;
  }) {
    const systemText = params.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const contents = params.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

    const result = await callGeminiWithFallback<{
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
    }>({
      timeoutMs: Math.min(40_000, params.timeoutMs ?? 40_000),
      totalTimeoutMs: params.timeoutMs,
      body: {
        ...(systemText ? { system_instruction: { parts: [{ text: systemText }] } } : {}),
        contents,
        generationConfig: {
          temperature: params.temperature ?? 0.25,
          maxOutputTokens: params.maxTokens ?? 4096,
          ...(params.jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      },
    });

    const text =
      result.data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";
    if (!text) {
      throw new AppError(
        "GEMINI_EMPTY_RESPONSE",
        `Gemini (${result.modelUsed}) returned an empty response.`,
        502
      );
    }
      const usage = result.data.usageMetadata;
      return { content: text, model: result.modelUsed, provider: this.name,
        usage: usage ? { promptTokens: usage.promptTokenCount ?? 0, completionTokens: usage.candidatesTokenCount ?? 0, totalTokens: usage.totalTokenCount ?? 0 } : undefined };
  }
}

/**
 * Returns all configured web search providers ordered by preference for automatic failover.
 */
export function getConfiguredWebSearchChain(): WebSearchProvider[] {
  const preferred = cleanEnv("WEB_SEARCH_PROVIDER").toLowerCase();
  const tavily = cleanEnv("TAVILY_API_KEY");
  const brave = cleanEnv("BRAVE_SEARCH_API_KEY");
  const geminiReady = isGeminiConfigured();

  const pool: Record<string, WebSearchProvider | null> = {
    tavily: tavily ? new TavilySearchProvider(tavily) : null,
    brave: brave ? new BraveSearchProvider(brave) : null,
    gemini: geminiReady ? new GeminiSearchProvider() : null,
  };

  const order = [preferred, "tavily", "brave", "gemini"].filter(
    (k, i, a) => Boolean(k) && a.indexOf(k) === i
  );

  return order
    .map((key) => pool[key] ?? null)
    .filter((p): p is WebSearchProvider => p !== null);
}

export function getConfiguredWebSearchProvider(): WebSearchProvider | null {
  return getConfiguredWebSearchChain()[0] ?? null;
}

/**
 * Runs web search with automatic failover across configured providers (Tavily -> Brave -> Gemini).
 */
export async function searchWithFallback(
  query: string,
  maxResults = 6
): Promise<{ items: WebSearchResultItem[]; providerUsed: string }> {
  const chain = getConfiguredWebSearchChain();
  if (chain.length === 0) {
    throw new AppError(
      "SEARCH_NOT_CONFIGURED",
      "No web search provider is configured. Add TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or GEMINI_API_KEY in .env.",
      503
    );
  }

  let lastError: unknown = null;
  for (let i = 0; i < chain.length; i++) {
    const provider = chain[i];
    try {
      const items = await provider.search(query, maxResults);
      return { items, providerUsed: provider.name };
    } catch (err) {
      lastError = err;
      console.warn("[WEB_SEARCH_FALLBACK]", {
        failedProvider: provider.name,
        nextProvider: chain[i + 1]?.name ?? null,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  throw lastError instanceof AppError
    ? lastError
    : new AppError(
        "ALL_SEARCH_PROVIDERS_FAILED",
        "All configured web search providers are currently unavailable.",
        503
      );
}

export function getResearchProviderStatus() {
  const searchChain = getConfiguredWebSearchChain();
  return {
    sarvamReady: isSarvamConfigured(),
    geminiReady: isGeminiConfigured(),
    geminiModelChain: isGeminiConfigured() ? getGeminiModelChain() : [],
    webSearchReady: searchChain.length > 0,
    activeSearchProvider: searchChain[0]?.name ?? null,
    availableSearchProviders: searchChain.map((p) => p.name),
    activePrimaryLlm: isSarvamConfigured()
      ? "sarvam-105b"
      : isGeminiConfigured()
        ? getGeminiModelChain()[0]
        : null,
  };
}

export async function synthesizeWithFallback(params: {
  messages: SarvamChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
  validate?: (content: string) => void;
}) {
  const sarvamReady = isSarvamConfigured();
  const geminiReady = isGeminiConfigured();
  const deadline = params.timeoutMs === undefined ? Infinity : Date.now() + params.timeoutMs;

  if (!sarvamReady && !geminiReady) {
    throw new AppError(
      "NO_LLM_CONFIGURED",
      "Configure SARVAM_API_KEY or GEMINI_API_KEY to synthesize research results.",
      503
    );
  }

  if (sarvamReady) {
    try {
      const result = await new SarvamResearchProvider().synthesize({ ...params,
        timeoutMs: params.timeoutMs === undefined ? undefined : Math.max(1, Math.floor(params.timeoutMs * (geminiReady ? 0.65 : 1))) });
      params.validate?.(result.content);
      return result;
    } catch (sarvamErr) {
      if (!geminiReady) throw sarvamErr;
      console.warn(
        "[RESEARCH_LLM_FALLBACK] Sarvam failed; rotating across Gemini model chain:",
        sarvamErr instanceof Error ? sarvamErr.message : sarvamErr
      );
    }
  }

  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new AppError("AI_PROVIDER_TIMEOUT", "AI services took too long. Please retry shortly.", 503);
  const result = await new GeminiResearchProvider().synthesize({ ...params, timeoutMs: Number.isFinite(remaining) ? remaining : undefined });
  params.validate?.(result.content);
  return result;
}

/**
 * Deduplicates web search results by normalized URL.
 */
export function deduplicateSources(items: WebSearchResultItem[]): WebSearchResultItem[] {
  const seen = new Set<string>();
  const out: WebSearchResultItem[] = [];
  for (const item of items) {
    const key = item.url.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}
