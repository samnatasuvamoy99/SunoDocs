import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db/prisma";
import type { PrismaLanguageCode } from "@/types";

const ALLOWED_PRISMA_LANGS = new Set<string>(["EN_IN", "BN_IN", "HI_IN"]);

function normalizePreferredLanguage(value: unknown): PrismaLanguageCode {
  if (typeof value !== "string") return "EN_IN";
  const upper = value.trim().toUpperCase().replace("-", "_");
  if (ALLOWED_PRISMA_LANGS.has(upper)) {
    return upper as PrismaLanguageCode;
  }
  return "EN_IN";
}

const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(
  /\/+$/,
  ""
);

const extraTrustedOrigins = (process.env.TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// When running locally over HTTP (dev or LAN demo), also trust private Wi-Fi/LAN IPv4 origins
// so phones on the same network can sign in without Better Auth CSRF rejections.
// HTTPS production stays strictly locked to APP_URL + TRUSTED_ORIGINS.
const localLanOrigins = appUrl.startsWith("https://")
  ? []
  : [
      "http://localhost:*",
      "http://127.0.0.1:*",
      "http://192.168.*.*:*",
      "http://10.*.*.*:*",
      "http://172.*.*.*:*",
    ];

export const auth = betterAuth({
  secret: process.env.AUTH_SECRET,
  baseURL: appUrl,
  trustedOrigins: Array.from(
    new Set([appUrl, ...extraTrustedOrigins, ...localLanOrigins])
  ),
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh daily
    cookieCache: {
      enabled: false, // Always verify against Neon PostgreSQL
    },
  },
  user: {
    additionalFields: {
      preferredLanguage: {
        type: "string",
        required: false,
        defaultValue: "EN_IN",
        input: true,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const lang = normalizePreferredLanguage(
            (user as Record<string, unknown>).preferredLanguage
          );
          return {
            data: {
              ...user,
              preferredLanguage: lang,
            },
          };
        },
      },
    },
  },
  advanced: {
    database: { joins: true },
    useSecureCookies:
      process.env.NODE_ENV === "production" && appUrl.startsWith("https://"),
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
