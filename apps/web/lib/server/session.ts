/**
 * Server-side session check for layouts and pages. Asks the API (the source of
 * truth) with the browser's cookies. The proxy's cookie check is only a fast
 * first guess; this is the real one.
 */
import type { ApiResponse, MeData } from "@aurafit/shared";
import { cookies } from "next/headers";
import { cache } from "react";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

export type SessionResult =
  { status: "signed-in"; me: MeData } | { status: "signed-out" } | { status: "suspended" };

/** Cached per request, so a layout and a page can both ask without a second call. */
export const getSession = cache(async (): Promise<SessionResult> => {
  const cookieHeader = (await cookies()).toString();
  if (!cookieHeader) return { status: "signed-out" };

  const res = await fetch(`${apiUrl}/api/v1/me`, {
    headers: { cookie: cookieHeader },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (res.status === 401) return { status: "signed-out" };
  if (res.status === 403) return { status: "suspended" };
  if (!res.ok) throw new Error(`Could not check the session (API responded ${res.status})`);
  const body = (await res.json()) as ApiResponse<MeData>;
  return { status: "signed-in", me: body.data! };
});
