import { getSarvamConfig } from "./config";
import { sarvamFetch } from "./client";
import { SarvamError } from "./errors";
import type { SarvamEmbeddingResponse } from "./types";
import type { EmbeddingProvider } from "@/lib/rag/types";

interface RawEmbeddingsResponse {
  model?: string;
  data?: Array<{
    index?: number;
    embedding?: number[];
  }>;
}

/**
 * Calls Sarvam Embeddings V2 (`POST /v2/embeddings`) with `embeddinggemma-2` (768 dims).
 */
export async function createSarvamEmbeddings(
  inputs: string[],
  options: { timeoutMs?: number } = {}
): Promise<SarvamEmbeddingResponse> {
  const config = getSarvamConfig();
  const model = config.models.embedding;

  const raw = await sarvamFetch<RawEmbeddingsResponse>(
    config.endpoints.embeddings,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      timeoutMs: options.timeoutMs ?? config.timeoutsMs.embeddings,
      body: JSON.stringify({
        model,
        input: inputs,
      }),
    }
  );

  const sorted = (raw.data ?? [])
    .slice()
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

  if (sorted.length !== inputs.length) {
    throw new SarvamError(
      "INVALID_RESPONSE",
      "Sarvam embeddings response count did not match input count."
    );
  }

  const embeddings = sorted.map((item) => {
    if (
      !Array.isArray(item.embedding) ||
      item.embedding.length !== config.models.embeddingDimensions
    ) {
      throw new SarvamError(
        "INVALID_RESPONSE",
        `Expected ${config.models.embeddingDimensions}-dimension embedding vector.`
      );
    }
    return item.embedding;
  });

  return {
    model: raw.model ?? model,
    embeddings,
    dimensions: config.models.embeddingDimensions,
  };
}

export function createSarvamEmbeddingProvider(options: { timeoutMs?: number } = {}): EmbeddingProvider {
  const config = getSarvamConfig();
  return {
    modelName: config.models.embedding,
    dimensions: config.models.embeddingDimensions,
    async embedTexts(texts: string[]) {
      const res = await createSarvamEmbeddings(texts, options);
      return res.embeddings;
    },
  };
}
