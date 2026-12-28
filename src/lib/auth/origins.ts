const PRODUCTION_ORIGIN = "https://sunodocs.suvamoy.online";

/** Trust configured destinations, never an arbitrary incoming Host/Origin header. */
export function authOrigins(env: Record<string, string | undefined>) {
  const configured = (env.APP_URL ?? env.BETTER_AUTH_URL ?? "").trim().replace(/\/+$/, "");
  const vercel = env.VERCEL === "1";
  const appUrl = vercel
    ? (configured.startsWith("https://") ? configured : PRODUCTION_ORIGIN)
    : configured || "http://localhost:3000";
  const deploymentOrigins = vercel
    ? [env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL].flatMap(host => {
      if (!host || !/^[a-z0-9.-]+\.vercel\.app$/i.test(host)) return [];
      return [`https://${host.toLowerCase()}`];
    }) : [];
  const extra = (env.TRUSTED_ORIGINS ?? "").split(",").map(o => o.trim().replace(/\/+$/, "")).filter(Boolean);
  const local = !vercel && !appUrl.startsWith("https://")
    ? ["http://localhost:*", "http://127.0.0.1:*", "http://192.168.*.*:*", "http://10.*.*.*:*", "http://172.*.*.*:*"] : [];
  return { appUrl, trustedOrigins: [...new Set([appUrl, ...(vercel ? [PRODUCTION_ORIGIN] : []), ...deploymentOrigins, ...extra, ...local])],
    secureCookies: vercel || (env.NODE_ENV === "production" && appUrl.startsWith("https://")) };
}
