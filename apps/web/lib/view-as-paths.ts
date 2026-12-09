/** Pure helpers for admin "view a user" mode (see lib/view-as.tsx). */

/** API path for the viewed user's data: "/stats/overview" -> "/admin/users/:id/stats/overview". */
export function scopedApiPath(path: string, userId: string | null | undefined): string {
  return userId ? `/admin/users/${encodeURIComponent(userId)}${path}` : path;
}

/** Where a user-screen link goes when viewing someone as an admin. */
export function viewAsHref(href: string, userId: string): string {
  const base = `/admin/users/${encodeURIComponent(userId)}`;
  const [path = "", query] = href.split("?");
  const suffix = query ? `?${query}` : "";
  if (path === "/progress") return base;
  if (path === "/progress/body-weight") return `${base}/body-weight${suffix}`;
  if (path === "/history") return `${base}/history${suffix}`;
  const workout = /^\/history\/([^/]+)$/.exec(path);
  if (workout) return `${base}/workouts/${workout[1]}`;
  const exercise = /^\/progress\/exercises\/([^/]+)$/.exec(path);
  if (exercise) return `${base}/exercises/${exercise[1]}${suffix}`;
  return href;
}
