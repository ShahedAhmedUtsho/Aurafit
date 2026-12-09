import { ChartLine } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <>
      <PageHeader
        title="Progress"
        description="Strength, volume, records and body weight over time."
      />
      <EmptyState
        icon={ChartLine}
        title="No progress to show yet"
        description="Charts appear after your first finished workouts."
      />
    </>
  );
}
