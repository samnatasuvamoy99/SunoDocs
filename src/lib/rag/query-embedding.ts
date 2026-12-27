import { createSarvamEmbeddingProvider } from "@/lib/sarvam/embeddings";
import type { QueryEmbedding } from "./types";

/** Share this promise inside a request so text and visuals use exactly one API call. */
export async function createQueryEmbedding(query: string): Promise<QueryEmbedding | null> {
  try {
    const provider = createSarvamEmbeddingProvider({ timeoutMs: 6_000 });
    const [vector] = await provider.embedTexts([query]);
    if (vector?.length !== 768 || !vector.every(Number.isFinite)) return null;
    return { vector, model: provider.modelName };
  } catch {
    return null; // Both retrieval legs can still use full-text search.
  }
}
