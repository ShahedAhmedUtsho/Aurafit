import { NextResponse, type NextRequest } from "next/server";

/** Better Auth's session cookie (cookiePrefix "aurafit"; "__Secure-" on HTTPS). */
const SESSION_COOKIES = ["aurafit.session_token", "__Secure-aurafit.session_token"];

/**
 * A fast first check: without a session cookie, app pages send you to /login
 * straight away. Pages still verify the session with the API, and the API
 * checks every request on its own.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name));

  if (!hasSession) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }

  // Lets the server layout send an expired session back to the same page after login.
  const headers = new Headers(request.headers);
  headers.set("x-pathname", `${pathname}${search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    "/home/:path*",
    "/workout/:path*",
    "/routines/:path*",
    "/exercises/:path*",
    "/progress/:path*",
    "/history/:path*",
    "/profile/:path*",
    "/admin/:path*",
  ],
};
