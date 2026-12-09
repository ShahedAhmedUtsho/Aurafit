import type { Metadata } from "next";
import { WorkoutSummary } from "./workout-summary";

export const metadata: Metadata = { title: "Workout summary" };

export default async function WorkoutSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WorkoutSummary id={id} />;
}
