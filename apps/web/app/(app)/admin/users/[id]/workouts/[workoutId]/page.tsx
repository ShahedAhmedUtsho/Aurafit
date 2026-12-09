import { WorkoutDetail } from "@/app/(app)/history/[id]/workout-detail";

export default async function AdminUserWorkoutPage({
  params,
}: {
  params: Promise<{ workoutId: string }>;
}) {
  const { workoutId } = await params;
  return <WorkoutDetail id={workoutId} />;
}
