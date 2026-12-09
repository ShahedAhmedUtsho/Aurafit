import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { HistoryView } from "./history-view";

export const metadata: Metadata = { title: "History" };

export default function HistoryPage() {
  return (
    <>
      <PageHeader title="History" description="Every workout you've finished." />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <HistoryView />
      </Suspense>
    </>
  );
}
