import { Dumbbell } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage() {
  return (
    <>
      <PageHeader
        title="Workout"
        description="Log your sets as you go. Every set is saved right away."
      />
      <EmptyState
        icon={Dumbbell}
        title="No workout in progress"
        description="When you start a workout, it will be here, with last time's numbers and today's suggestion for each exercise."
      />
    </>
  );
}
