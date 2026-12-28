import { Errors } from "@/lib/errors/app-error";

interface BucketRule {
  max: number;
  windowSec: number;
}

type RateLimitConfigMap = Record<string, BucketRule>;

const DEFAULT_RULES: RateLimitConfigMap = {
  upload: { max: 10, windowSec: 300 },
  chat: { max: 30, windowSec: 60 },
  tts: { max: 15, windowSec: 60 },
  stt: { max: 15, windowSec: 60 },
  generate: { max: 10, windowSec: 60 },
  exam: { max: 12, windowSec: 60 },
  research: { max: 20, windowSec: 60 },
  visual: { max: 12, windowSec: 60 },
  "adaptive-read": { max: 60, windowSec: 60 },
  "adaptive-write": { max: 30, windowSec: 60 },
};

function getRules(): RateLimitConfigMap {
  const raw = process.env.RATE_LIMIT_CONFIGURATION;
  if (!raw) return DEFAULT_RULES;
  try {
    const parsed = JSON.parse(raw) as RateLimitConfigMap;
    return { ...DEFAULT_RULES, ...parsed };
  } catch {
    return DEFAULT_RULES;
  }
}

declare global {
  var __sunodocsRateBuckets: Map<string, number[]> | undefined;
}

/**
 * Lightweight Redis-free sliding-window rate limiter (per-process / warm lambda).
 * Uses RATE_LIMIT_CONFIGURATION from environment variables.
 */
export function enforceRateLimit(bucket: keyof typeof DEFAULT_RULES | string, identifier: string): void {
  const rules = getRules();
  const rule = rules[bucket];
  if (!rule) return;

  if (!globalThis.__sunodocsRateBuckets) {
    globalThis.__sunodocsRateBuckets = new Map();
  }

  const key = `${bucket}:${identifier}`;
  const now = Date.now();
  const cutoff = now - rule.windowSec * 1000;
  const timestamps = (globalThis.__sunodocsRateBuckets.get(key) ?? []).filter(
    (ts) => ts > cutoff
  );

  if (timestamps.length >= rule.max) {
    throw Errors.rateLimited(
      `Too many ${bucket} requests. Please wait a moment and try again.`
    );
  }

  timestamps.push(now);
  globalThis.__sunodocsRateBuckets.set(key, timestamps);
}
