import { Skeleton } from "@/components/ui/skeleton";

export function BuilderSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-48 rounded-xl" />
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}
