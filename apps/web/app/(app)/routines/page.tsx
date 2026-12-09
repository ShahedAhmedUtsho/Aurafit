import { ListChecks } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Routines" };

export default function RoutinesPage() {
  return (
    <>
      <PageHeader
        title="Routines"
        description="Your plans: exercises, sets, rep ranges and rest."
      />
      <EmptyState
        icon={ListChecks}
        title="No routines yet"
        description="Your routines and the starter templates will be listed here."
      />
    </>
  );
}
