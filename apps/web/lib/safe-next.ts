const ORIGIN = "http://aurafit.invalid";

/** Only same-site paths are allowed after login, so ?next= can't send anyone to another site. */
export function safeNextPath(next: unknown, fallback = "/home"): string {
  if (typeof next !== "string" || !next.startsWith("/")) return fallback;
  // Browsers drop tabs/newlines and treat "\" like "/", so "/\t/evil.com" would become "//evil.com".
  // eslint-disable-next-line no-control-regex -- control characters are exactly what we reject
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  try {
    const url = new URL(next, ORIGIN);
    if (url.origin !== ORIGIN) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
