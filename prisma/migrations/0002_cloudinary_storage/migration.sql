-- Migrate storage provider metadata from R2 (`storageKey`) to Cloudinary
-- (`cloudinaryPublicId`, `cloudinaryResourceType`, `cloudinaryFormat`).
-- Safe for empty or populated databases; preserves all non-storage rows and
-- does not delete any external storage objects.

BEGIN;

-- Update StorageProvider enum to CLOUDINARY
ALTER TYPE "StorageProvider" RENAME TO "StorageProvider_old";
CREATE TYPE "StorageProvider" AS ENUM ('CLOUDINARY');

ALTER TABLE "Document" ALTER COLUMN "storageProvider" DROP DEFAULT;
ALTER TABLE "AudioAsset" ALTER COLUMN "storageProvider" DROP DEFAULT;

ALTER TABLE "Document"
  ALTER COLUMN "storageProvider" TYPE "StorageProvider" USING ('CLOUDINARY'::"StorageProvider");
ALTER TABLE "AudioAsset"
  ALTER COLUMN "storageProvider" TYPE "StorageProvider" USING ('CLOUDINARY'::"StorageProvider");

ALTER TABLE "Document" ALTER COLUMN "storageProvider" SET DEFAULT 'CLOUDINARY';
ALTER TABLE "AudioAsset" ALTER COLUMN "storageProvider" SET DEFAULT 'CLOUDINARY';

DROP TYPE "StorageProvider_old";

-- Update Document columns
ALTER TABLE "Document"
  ADD COLUMN IF NOT EXISTS "cloudinaryPublicId" TEXT,
  ADD COLUMN IF NOT EXISTS "cloudinaryResourceType" TEXT NOT NULL DEFAULT 'raw',
  ADD COLUMN IF NOT EXISTS "cloudinaryFormat" TEXT NOT NULL DEFAULT 'pdf',
  ADD COLUMN IF NOT EXISTS "thumbnailPublicId" TEXT,
  ADD COLUMN IF NOT EXISTS "thumbnailResourceType" TEXT,
  ADD COLUMN IF NOT EXISTS "thumbnailFormat" TEXT;

UPDATE "Document"
SET "cloudinaryPublicId" = "storageKey"
WHERE "cloudinaryPublicId" IS NULL AND "storageKey" IS NOT NULL;

UPDATE "Document"
SET "thumbnailPublicId" = "thumbnailStorageKey"
WHERE "thumbnailPublicId" IS NULL AND "thumbnailStorageKey" IS NOT NULL;

ALTER TABLE "Document"
  ALTER COLUMN "cloudinaryPublicId" SET NOT NULL;

DROP INDEX IF EXISTS "Document_storageKey_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Document_cloudinaryPublicId_key" ON "Document"("cloudinaryPublicId");

ALTER TABLE "Document"
  DROP COLUMN IF EXISTS "storageKey",
  DROP COLUMN IF EXISTS "thumbnailStorageKey";

-- Update AudioAsset columns
ALTER TABLE "AudioAsset"
  ADD COLUMN IF NOT EXISTS "cloudinaryPublicId" TEXT,
  ADD COLUMN IF NOT EXISTS "cloudinaryResourceType" TEXT,
  ADD COLUMN IF NOT EXISTS "cloudinaryFormat" TEXT;

UPDATE "AudioAsset"
SET "cloudinaryPublicId" = "storageKey",
    "cloudinaryResourceType" = 'video'
WHERE "cloudinaryPublicId" IS NULL AND "storageKey" IS NOT NULL;

ALTER TABLE "AudioAsset"
  DROP COLUMN IF EXISTS "storageKey";

COMMIT;
