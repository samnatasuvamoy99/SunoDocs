export interface ChunkCandidate {
  id: string;
  documentId: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  score: number;
  retrievalMode: "vector" | "fts" | "hybrid";
}

export interface EmbeddingProvider {
  readonly modelName: string;
  readonly dimensions: number;
  embedTexts(texts: string[]): Promise<number[][]>;
}

export interface RetrievalOptions {
  userId: string;
  documentIds: string[];
  query: string;
  topK?: number;
  queryEmbedding?: Promise<QueryEmbedding | null>;
}

export interface QueryEmbedding { vector: number[]; model: string }
