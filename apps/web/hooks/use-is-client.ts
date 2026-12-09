"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** false during server rendering and hydration, true after. Avoids hydration mismatches. */
export function useIsClient() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

/** Reads a browser-only value (e.g. sessionStorage) once hydrated; `fallback` on the server. */
export function useClientValue<T>(read: () => T, fallback: T) {
  return useSyncExternalStore(subscribe, read, () => fallback);
}
