import type { Metadata } from "next";
import { Suspense } from "react";
import { RoutinesView } from "./routines-view";

export const metadata: Metadata = { title: "Routines" };

export default function RoutinesPage() {
  return (
    // useSearchParams (the ?tab= value) needs a Suspense boundary.
    <Suspense>
      <RoutinesView />
    </Suspense>
  );
}
