import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Next.js 16 Proxy — fast optimistic route guard for auth & dashboard routes.
 * NOTE: Full database session verification always runs inside Server Components
 * (`requirePageSession`) and Route Handlers (`requireApiSession`).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);

  if (pathname.startsWith("/dashboard")) {
    if (!sessionCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Cookie presence does not establish a valid session. Auth pages must remain
  // reachable when an expired, revoked, or pre-deployment cookie is present;
  // otherwise the verified dashboard guard redirects straight back here forever.

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
