import type { Metadata } from "next";
import { WorkoutScreen } from "./workout-screen";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage() {
  return <WorkoutScreen />;
}
