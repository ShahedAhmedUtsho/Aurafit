import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminView } from "./admin-view";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

export default function AdminPage() {
  return (
    <>
      <PageHeader
        title="Admin"
        description="Monitor activity, manage users and the shared exercise library."
      />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <AdminView />
      </Suspense>
    </>
  );
}
