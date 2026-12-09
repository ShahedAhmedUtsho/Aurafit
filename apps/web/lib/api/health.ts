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
    if (!res.ok) return { ok: false, error: `API responded with ${res.status}` };
    return { ok: true, data: (await res.json()) as HealthResponse };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown error" };
  }
}
