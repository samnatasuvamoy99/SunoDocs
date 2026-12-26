-- Run this SQL against your Neon PostgreSQL database after Prisma creates tables
-- (or include it in your initial custom migration).

CREATE EXTENSION IF NOT EXISTS vector;

-- HNSW cosine similarity index for fast pgvector retrieval (Sarvam embeddinggemma-2 = 768 dims)
CREATE INDEX IF NOT EXISTS idx_document_chunk_embedding_hnsw
  ON "DocumentChunk"
  USING hnsw (embedding vector_cosine_ops);

-- Full-text search GIN index for hybrid / fallback keyword retrieval
CREATE INDEX IF NOT EXISTS idx_document_chunk_content_fts
  ON "DocumentChunk"
  USING gin (to_tsvector('english', content));
