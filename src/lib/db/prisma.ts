import { PrismaClient } from "@prisma/client";

declare global {
  var __sunodocsPrisma: PrismaClient | undefined;
}

/**
 * Normalizes Neon pooled (`-pooler`) URLs for Prisma:
 * - adds `pgbouncer=true` so prepared statements don't fail or stall under PgBouncer
 * - sets sensible `connect_timeout` / `pool_timeout` for serverless scale-to-zero wakeups
 * - caps dev `connection_limit=5` to minimize idle socket churn logs
 */
function buildRuntimeDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return undefined;

  try {
    const url = new URL(raw);
    if (url.hostname.includes("-pooler") && !url.searchParams.has("pgbouncer")) {
      url.searchParams.set("pgbouncer", "true");
    }
    if (!url.searchParams.has("connect_timeout")) {
      url.searchParams.set("connect_timeout", "15");
    }
    if (!url.searchParams.has("pool_timeout")) {
      url.searchParams.set("pool_timeout", "20");
    }
    if (
      process.env.NODE_ENV === "development" &&
      !url.searchParams.has("connection_limit")
    ) {
      url.searchParams.set("connection_limit", "5");
    }
    return url.toString();
  } catch {
    return raw;
  }
}

const runtimeUrl = buildRuntimeDatabaseUrl();

/**
 * Reusable singleton Prisma Client to prevent exhausting Neon PostgreSQL
 * connections across Next.js hot reloads and serverless invocations.
 */
export const prisma =
  globalThis.__sunodocsPrisma ??
  new PrismaClient({
    ...(runtimeUrl ? { datasourceUrl: runtimeUrl } : {}),
    log:
      process.env.NODE_ENV === "development"
        ? ["error", "warn"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__sunodocsPrisma = prisma;
}
