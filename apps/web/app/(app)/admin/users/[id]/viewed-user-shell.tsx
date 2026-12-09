"use client";

import { ArrowLeft, Eye } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminUser } from "@/hooks/use-admin";
import { ApiError } from "@/lib/api/client";
import { ViewAsProvider } from "@/lib/view-as";

/**
 * Frame for every /admin/users/[id] page: a read-only notice naming the user,
 * and the view-as context so the user's own screens load this user's data.
 */
export function ViewedUserShell({ userId, children }: { userId: string; children: ReactNode }) {
  const user = useAdminUser(userId);
  const pathname = usePathname();
  const base = `/admin/users/${userId}`;
  const onOverview = pathname === base;

  if (user.isError) {
    const missing = user.error instanceof ApiError && user.error.status === 404;
    return (
      <div className="grid gap-4">
        <BackToUsers />
        <ErrorState
          message={missing ? "This user doesn't exist (or was deleted)." : user.error.message}
          onRetry={missing ? undefined : () => user.refetch()}
        />
      </div>
    );
  }

  return (
    <ViewAsProvider userId={userId}>
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <BackToUsers />
          {onOverview ? null : (
            <Button variant="ghost" asChild className="w-fit">
              <Link href={base}>
                {user.data ? `${user.data.user.name}'s overview` : "Overview"}
              </Link>
            </Button>
          )}
        </div>
        <div
          role="note"
          className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm"
        >
          <Eye className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            {user.data ? (
              <>
                You&apos;re viewing <strong>{user.data.user.name}</strong>&apos;s data as an admin.
              </>
            ) : (
              <Skeleton className="inline-block h-4 w-48 align-middle" />
            )}{" "}
            Read-only: nothing here can be changed. Opening a user is recorded in the security log.
          </span>
        </div>
        <div>{children}</div>
      </div>
    </ViewAsProvider>
  );
}

function BackToUsers() {
  return (
    <Button variant="ghost" asChild className="w-fit">
      <Link href="/admin?tab=users">
        <ArrowLeft data-icon="inline-start" aria-hidden="true" />
        All users
      </Link>
    </Button>
  );
}
