import type { HealthResponse } from "@aurafit/shared";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

export type HealthResult = { ok: true; data: HealthResponse } | { ok: false; error: string };

/** Server-side health check: calls the Express API directly (no browser involved). */
export async function getApiHealth(): Promise<HealthResult> {
  try {
    const res = await fetch(`${apiUrl}/api/v1/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    const body = (await res.json().catch(() => null)) as HealthResponse | null;
    if (res.ok && body?.success) return { ok: true, data: body };
    return { ok: false, error: body?.message ?? `API responded with ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown error" };
  }
}
