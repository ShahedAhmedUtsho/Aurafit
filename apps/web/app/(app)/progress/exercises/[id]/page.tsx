import type { Metadata } from "next";
import { ExerciseProgress } from "./exercise-progress";

export const metadata: Metadata = { title: "Exercise progress" };

export default async function ExerciseProgressPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ExerciseProgress id={id} />;
}
