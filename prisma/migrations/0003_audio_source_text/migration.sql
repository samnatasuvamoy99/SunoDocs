-- Store optional source text (<= 2500 chars) on AudioAsset so custom pasted-text clips
-- support one-click translation and playback in English, Bengali, and Hindi.
ALTER TABLE "AudioAsset"
  ADD COLUMN IF NOT EXISTS "sourceText" TEXT;
