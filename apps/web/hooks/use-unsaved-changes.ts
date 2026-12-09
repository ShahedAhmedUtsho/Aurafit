"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Warns before leaving a page with unsaved changes:
 * - closing or reloading the tab: the browser's own "Leave site?" prompt;
 * - clicking a link inside the app: `pendingHref` is set, so the page can ask
 *   with its own dialog, then call `confirmLeave()` or `cancelLeave()`.
 *
 * The App Router has no way to block the browser's Back button, so that one
 * is not covered.
 */
export function useUnsavedChanges(dirty: boolean) {
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const bypass = useRef(false);

  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (bypass.current) return;
      event.preventDefault();
    };

    // Capture phase on document runs before React's (and next/link's) handlers.
    const onClick = (event: MouseEvent) => {
      if (bypass.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const current = window.location;
      if (url.pathname === current.pathname && url.search === current.search) return;

      event.preventDefault();
      event.stopPropagation();
      setPendingHref(`${url.pathname}${url.search}${url.hash}`);
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  /** Navigate without asking, e.g. right after a successful save. */
  const leave = useCallback(
    (href: string) => {
      bypass.current = true;
      router.push(href);
    },
    [router],
  );

  const confirmLeave = useCallback(() => {
    if (pendingHref) leave(pendingHref);
    setPendingHref(null);
  }, [pendingHref, leave]);

  const cancelLeave = useCallback(() => setPendingHref(null), []);

  return { pendingHref, confirmLeave, cancelLeave, leave };
}
