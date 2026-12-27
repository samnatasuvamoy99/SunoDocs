import { PrismaClient } from "@prisma/client";
import { buildRuntimeDatabaseUrl } from "./config";

declare global {
  var __sunodocsPrisma: PrismaClient | undefined;
}

const runtimeUrl = buildRuntimeDatabaseUrl(process.env.DATABASE_URL);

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

globalThis.__sunodocsPrisma = prisma;
