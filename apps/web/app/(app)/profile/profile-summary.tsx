"use client";

import { LogOut } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/error-state";
import { useMe } from "@/hooks/use-me";
import { useSignOut } from "@/hooks/use-sign-out";

export function ProfileSummary() {
  const me = useMe();
  const signOut = useSignOut();

  if (me.isPending) return <Skeleton className="h-48" />;
  if (me.isError) return <ErrorState message={me.error.message} onRetry={() => me.refetch()} />;

  const { user, settings } = me.data;
  const rows: [string, string][] = [
    ["Email", user.email],
    ["Units", settings.unit === "KG" ? "Kilograms" : "Pounds"],
    ["Default weight increment", `${settings.defaultIncrementKg} kg`],
    ["Default rest", `${settings.defaultRestSeconds} s`],
    ["Timezone", settings.timezone],
  ];

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
            {user.name}
            {user.role === "ADMIN" ? <Badge>Admin</Badge> : null}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-all">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      <Button
        variant="outline"
        className="w-full sm:w-fit"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
      >
        <LogOut data-icon="inline-start" aria-hidden="true" />
        {signOut.isPending ? "Logging out…" : "Log out"}
      </Button>
    </div>
  );
}
