import { ExerciseProgress } from "@/app/(app)/progress/exercises/[id]/exercise-progress";

export default async function AdminUserExercisePage({
  params,
}: {
  params: Promise<{ exerciseId: string }>;
}) {
  const { exerciseId } = await params;
  return <ExerciseProgress id={exerciseId} />;
}
