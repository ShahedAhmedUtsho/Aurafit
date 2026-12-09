import { Shield } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

export default function AdminPage() {
  return (
    <>
      <PageHeader title="Admin" description="Manage the shared exercise library." />
      <EmptyState
        icon={Shield}
        title="Admin tools are coming"
        description="Library management screens are added in a later phase."
      />
    </>
  );
}
