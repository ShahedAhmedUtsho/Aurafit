import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ActiveWorkoutStatus } from "./active-workout-status";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage() {
  return (
    <>
      <PageHeader
        title="Workout"
        description="Log your sets as you go. Every set is saved right away."
      />
      <ActiveWorkoutStatus />
    </>
  );
}
