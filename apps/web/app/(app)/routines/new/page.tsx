import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { NewRoutine } from "./new-routine";

export const metadata: Metadata = { title: "New routine" };

export default function NewRoutinePage() {
  return (
    <>
      <PageHeader title="New routine" description="Pick exercises and set your targets." />
      <NewRoutine />
    </>
  );
}
