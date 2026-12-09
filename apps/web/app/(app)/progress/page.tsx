import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProgressView } from "./progress-view";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <>
      <PageHeader
        title="Progress"
        description="Strength, volume, records and body weight over time."
      />
      <ProgressView />
    </>
  );
}
