import { Suspense } from "react";
import { HistoryView } from "@/app/(app)/history/history-view";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminUserHistoryPage() {
  return (
    <>
      <h2 className="mb-4 text-xl font-semibold">History</h2>
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <HistoryView />
      </Suspense>
    </>
  );
}
