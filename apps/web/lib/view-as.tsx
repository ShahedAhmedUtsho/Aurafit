"use client";

import { createContext, useContext, type ReactNode } from "react";
import { viewAsHref } from "@/lib/view-as-paths";

/**
 * Admin monitoring: the user's own screens (progress, history, a workout,
 * exercise progress, body weight) rendered for another user, read-only.
 *
 * Inside <ViewAsProvider userId>, data hooks call the admin "view a user" API
 * routes instead of the user's own, links stay inside /admin/users/[id], and
 * screens hide every button that would change data.
 */
const ViewAsContext = createContext<string | null>(null);

export function ViewAsProvider({ userId, children }: { userId: string; children: ReactNode }) {
  return <ViewAsContext.Provider value={userId}>{children}</ViewAsContext.Provider>;
}

/** The user being viewed, or null on the signed-in user's own screens. */
export function useViewAsUserId(): string | null {
  return useContext(ViewAsContext);
}

/** For screens shared with admin monitoring: read-only flag and link mapping. */
export function useViewAs() {
  const userId = useViewAsUserId();
  return {
    userId,
    readOnly: userId !== null,
    href: (href: string) => (userId ? viewAsHref(href, userId) : href),
  };
}
