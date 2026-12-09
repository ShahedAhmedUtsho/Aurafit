import type { Metadata } from "next";
import { EditRoutine } from "./edit-routine";

export const metadata: Metadata = { title: "Edit routine" };

export default async function EditRoutinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditRoutine id={id} />;
}
