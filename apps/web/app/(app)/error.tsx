"use client";

import { ErrorState } from "@/components/error-state";

/** Anything that fails while loading an app page (for example the API being down). */
export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="We couldn't load this page"
      message="AuraFit didn't respond. Check your connection, then try again."
      onRetry={reset}
    />
  );
}
