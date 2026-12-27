import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors/app-error";
import type { LanguageCode, PrismaLanguageCode } from "@/types";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  preferredLanguage: PrismaLanguageCode;
  languageCode: LanguageCode;
}

const PRISMA_TO_LANG: Record<PrismaLanguageCode, LanguageCode> = {
  EN_IN: "en-IN",
  BN_IN: "bn-IN",
  HI_IN: "hi-IN",
};

export function prismaLangToCode(lang: string | null | undefined): LanguageCode {
  if (lang === "BN_IN" || lang === "HI_IN" || lang === "EN_IN") {
    return PRISMA_TO_LANG[lang];
  }
  return "en-IN";
}

export function codeToPrismaLang(code: LanguageCode): PrismaLanguageCode {
  switch (code) {
    case "bn-IN":
      return "BN_IN";
    case "hi-IN":
      return "HI_IN";
    default:
      return "EN_IN";
  }
}

/**
 * Verifies the active session against Neon PostgreSQL using incoming headers.
 * Returns null if unauthenticated.
 */
// React cache only deduplicates within a server render, never across users/requests.
const getRenderSession = cache(async () => auth.api.getSession({ headers: await headers() }));
export async function getCurrentSession(requestHeaders?: Headers) {
  return requestHeaders ? auth.api.getSession({ headers: requestHeaders }) : getRenderSession();
}

/**
 * Server Component guard: enforces authentication against Neon PostgreSQL
 * and redirects unauthenticated visitors to `/login`.
 */
export async function requirePageSession(nextPath?: string): Promise<AuthenticatedUser> {
  const session = await getCurrentSession();
  if (!session?.user) {
    const query = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";
    redirect(`/login${query}`);
  }

  const rawLang = (session.user as { preferredLanguage?: string })
    .preferredLanguage;
  const preferredLanguage: PrismaLanguageCode =
    rawLang === "BN_IN" || rawLang === "HI_IN" ? rawLang : "EN_IN";

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    image: session.user.image ?? null,
    preferredLanguage,
    languageCode: prismaLangToCode(preferredLanguage),
  };
}

/**
 * Route Handler guard: enforces authentication and throws a typed 401 AppError.
 */
export async function requireApiSession(
  request: Request
): Promise<AuthenticatedUser> {
  const session = await getCurrentSession(request.headers);
  if (!session?.user) {
    throw Errors.unauthorized("Please sign in to access this resource.");
  }

  const rawLang = (session.user as { preferredLanguage?: string })
    .preferredLanguage;
  const preferredLanguage: PrismaLanguageCode =
    rawLang === "BN_IN" || rawLang === "HI_IN" ? rawLang : "EN_IN";

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    image: session.user.image ?? null,
    preferredLanguage,
    languageCode: prismaLangToCode(preferredLanguage),
  };
}

/**
 * Ownership guard for user-scoped documents.
 * Prevents horizontal privilege escalation / cross-user data leakage.
 */
export async function assertDocumentOwnership(
  documentId: string,
  userId: string
) {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId },
  });
  if (!doc) {
    throw Errors.notFound("Document not found or you do not have access.");
  }
  return doc;
}

/**
 * Ownership guard for user-scoped audio assets.
 */
export async function assertAudioOwnership(audioId: string, userId: string) {
  const asset = await prisma.audioAsset.findFirst({
    where: { id: audioId, userId },
  });
  if (!asset) {
    throw Errors.notFound("Audio asset not found or you do not have access.");
  }
  return asset;
}

/**
 * Safe relative redirect validator to prevent open-redirect vulnerabilities.
 */
export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/dashboard";
  }
  if (next.startsWith("/login") || next.startsWith("/register")) {
    return "/dashboard";
  }
  return next;
}
