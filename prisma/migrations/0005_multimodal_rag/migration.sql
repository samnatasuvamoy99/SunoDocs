CREATE TYPE "VisualProcessingStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'SKIPPED');
CREATE TYPE "VisualElementType" AS ENUM ('IMAGE', 'DIAGRAM', 'TABLE', 'GRAPH', 'EQUATION', 'FLOWCHART');

ALTER TABLE "DocumentPage"
  ADD COLUMN "visualStatus" "VisualProcessingStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "visualAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "visualError" TEXT,
  ADD COLUMN "visualProcessedAt" TIMESTAMP(3);

CREATE TABLE "DocumentVisualElement" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "pageId" TEXT NOT NULL,
  "pageNumber" INTEGER NOT NULL,
  "ordinal" INTEGER NOT NULL,
  "type" "VisualElementType" NOT NULL,
  "boundingBox" JSONB NOT NULL,
  "description" TEXT NOT NULL,
  "labels" JSONB NOT NULL DEFAULT '[]',
  "associatedChunkId" TEXT,
  "embeddingModel" TEXT,
  "embedding" vector(768),
  "modelUsed" TEXT NOT NULL,
  "processingMetadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DocumentVisualElement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DocumentVisualElement_documentId_pageNumber_ordinal_key" ON "DocumentVisualElement"("documentId", "pageNumber", "ordinal");
CREATE INDEX "DocumentVisualElement_documentId_pageNumber_idx" ON "DocumentVisualElement"("documentId", "pageNumber");
CREATE INDEX "DocumentVisualElement_associatedChunkId_idx" ON "DocumentVisualElement"("associatedChunkId");
CREATE INDEX "DocumentVisualElement_embedding_hnsw_idx" ON "DocumentVisualElement" USING hnsw ("embedding" vector_cosine_ops);
CREATE INDEX "DocumentVisualElement_description_fts_idx" ON "DocumentVisualElement" USING gin (to_tsvector('english', "description"));

ALTER TABLE "DocumentVisualElement" ADD CONSTRAINT "DocumentVisualElement_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentVisualElement" ADD CONSTRAINT "DocumentVisualElement_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "DocumentPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentVisualElement" ADD CONSTRAINT "DocumentVisualElement_associatedChunkId_fkey" FOREIGN KEY ("associatedChunkId") REFERENCES "DocumentChunk"("id") ON DELETE SET NULL ON UPDATE CASCADE;
