import type { Metadata } from "next";
import { WorkoutDetail } from "./workout-detail";

export const metadata: Metadata = { title: "Workout" };

export default async function WorkoutDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WorkoutDetail id={id} />;
}
