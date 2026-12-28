/** These defaults accept PDF inputs and structured JSON output. */
export const DEFAULT_VISION_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-2.5-flash"] as const;

export function getVisionModelChain(): string[] {
  const clean = (value: string) => value.trim().replace(/^["']|["']$/g, "").trim();
  const primary = clean(process.env.GEMINI_VISION_MODEL ?? "") || DEFAULT_VISION_MODELS[0];
  // An explicit list replaces the default fallbacks; the primary always runs first.
  const fallbacks = process.env.GEMINI_VISION_FALLBACK_MODELS === undefined
    ? DEFAULT_VISION_MODELS.filter(model => model !== primary)
    : process.env.GEMINI_VISION_FALLBACK_MODELS.split(",").map(clean).filter(Boolean);
  return [...new Set([primary, ...fallbacks])];
}
