"use client";

import type { AdminUserDto, ExerciseDto } from "@aurafit/shared";
import { cn } from "cn";
import { Archive, ArchiveRestore, BookOpen, Pencil, Plus, Search, Users } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { ExerciseFormSheet } from "@/components/exercises/exercise-form-sheet";
import { ExerciseRowContent } from "@/components/exercises/exercise-row";
import { RangeChips } from "@/components/range-chips";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useAdminExercises,
  useAdminUsers,
  useArchiveSharedExercise,
  useSetUserSuspended,
} from "@/hooks/use-admin";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useMe } from "@/hooks/use-me";

export function AdminView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "exercises" ? "exercises" : "users";
  return (
    <Tabs
      value={tab}
      onValueChange={(v) =>
        router.replace(v === "exercises" ? "/admin?tab=exercises" : "/admin", { scroll: false })
      }
    >
      <TabsList className="mb-4">
        <TabsTrigger value="users">Users</TabsTrigger>
        <TabsTrigger value="exercises">Shared exercises</TabsTrigger>
      </TabsList>
      <TabsContent value="users">
        <UsersPanel />
      </TabsContent>
      <TabsContent value="exercises">
        <ExercisesPanel />
      </TabsContent>
    </Tabs>
  );
}

function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        className="pl-9"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-2" aria-busy="true">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-16 rounded-xl" />
      ))}
    </div>
  );
}

// ─── Users ───────────────────────────────────────────────────────────────────

type StatusFilter = "all" | "ACTIVE" | "SUSPENDED";
const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
];

function UsersPanel() {
  const me = useMe();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const debounced = useDebouncedValue(search);
  const users = useAdminUsers({ search: debounced, status });
  const setSuspended = useSetUserSuspended();
  const [confirm, setConfirm] = useState<AdminUserDto | null>(null);

  const items = users.data?.pages.flatMap((p) => p.items) ?? [];
  const total = users.data?.pages[0]?.meta.total ?? 0;
  const suspending = confirm?.status === "ACTIVE";

  const onConfirm = () => {
    if (!confirm) return;
    setSuspended.mutate(
      { id: confirm.id, suspended: suspending },
      {
        onSuccess: (u) => {
          toast.success(
            u.status === "SUSPENDED" ? `${u.name} is suspended` : `${u.name} is active again`,
          );
          setConfirm(null);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <div className="grid gap-4">
      <SearchBox label="Search by name or email" value={search} onChange={setSearch} />
      <RangeChips label="Status" options={STATUS_OPTIONS} value={status} onChange={setStatus} />
      {users.isError ? (
        <ErrorState message={users.error.message} onRetry={() => users.refetch()} />
      ) : !users.data ? (
        <ListSkeleton />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No users found"
          description={debounced ? `Nobody matches “${debounced}”.` : "No users with this status."}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "user" : "users"}
          </p>
          <ul className={cn("grid gap-2", users.isPlaceholderData && "opacity-60")}>
            {items.map((u) => {
              const canChange = u.role !== "ADMIN" && u.id !== me.data?.user.id;
              return (
                <li
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="truncate">{u.name}</span>
                      {u.role === "ADMIN" ? <Badge>Admin</Badge> : null}
                      {u.status === "SUSPENDED" ? (
                        <Badge variant="destructive">Suspended</Badge>
                      ) : null}
                      {!u.emailVerified ? <Badge variant="outline">Unverified</Badge> : null}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                    <p className="text-sm text-muted-foreground">
                      Joined{" "}
                      {new Date(u.createdAt).toLocaleDateString([], {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}{" "}
                      · {u.workoutCount} {u.workoutCount === 1 ? "workout" : "workouts"}
                    </p>
                  </div>
                  {canChange ? (
                    <Button
                      variant={u.status === "ACTIVE" ? "outline" : "default"}
                      aria-label={`${u.status === "ACTIVE" ? "Suspend" : "Reactivate"} ${u.name}`}
                      onClick={() => setConfirm(u)}
                    >
                      {u.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {users.hasNextPage ? (
            <Button
              variant="outline"
              className="w-full sm:w-fit sm:justify-self-center"
              disabled={users.isFetchingNextPage}
              onClick={() => users.fetchNextPage()}
            >
              {users.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          ) : null}
        </>
      )}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {suspending ? `Suspend ${confirm?.name}?` : `Reactivate ${confirm?.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {suspending
                ? "They are logged out on every device and can't log in until reactivated. Their data is kept. This is recorded in the security log."
                : "They can log in again with their password. This is recorded in the security log."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={suspending ? "destructive" : "default"}
              disabled={setSuspended.isPending}
              onClick={onConfirm}
            >
              {setSuspended.isPending ? "Saving…" : suspending ? "Suspend" : "Reactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─── Shared exercises ────────────────────────────────────────────────────────

type ArchivedFilter = "active" | "archived" | "all";
const ARCHIVE_OPTIONS: { value: ArchivedFilter; label: string }[] = [
  { value: "active", label: "In use" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "All" },
];

function ExercisesPanel() {
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState<ArchivedFilter>("active");
  const debounced = useDebouncedValue(search);
  const exercises = useAdminExercises({ search: debounced, archived });
  const archive = useArchiveSharedExercise();
  const [editing, setEditing] = useState<ExerciseDto | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [confirm, setConfirm] = useState<ExerciseDto | null>(null);

  const items = exercises.data?.pages.flatMap((p) => p.items) ?? [];
  const total = exercises.data?.pages[0]?.meta.total ?? 0;

  const toggleArchive = (e: ExerciseDto) =>
    archive.mutate(
      { id: e.id, archived: !e.archivedAt },
      {
        onSuccess: (saved) => {
          toast.success(saved.archivedAt ? `${saved.name} archived` : `${saved.name} restored`);
          setConfirm(null);
        },
        onError: (err) => toast.error(err.message),
      },
    );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          The shared library every user picks from. Archiving hides an exercise from pickers; past
          workouts keep it.
        </p>
        <Button
          onClick={() => {
            setEditing(undefined);
            setFormOpen(true);
          }}
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          New shared exercise
        </Button>
      </div>
      <SearchBox label="Search shared exercises" value={search} onChange={setSearch} />
      <RangeChips label="Show" options={ARCHIVE_OPTIONS} value={archived} onChange={setArchived} />
      {exercises.isError ? (
        <ErrorState message={exercises.error.message} onRetry={() => exercises.refetch()} />
      ) : !exercises.data ? (
        <ListSkeleton />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No exercises found"
          description={
            debounced
              ? `No shared exercise matches “${debounced}”.`
              : archived === "archived"
                ? "Nothing is archived."
                : "The shared library is empty. Add the first exercise."
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "exercise" : "exercises"}
          </p>
          <ul className={cn("grid gap-2", exercises.isPlaceholderData && "opacity-60")}>
            {items.map((e) => (
              <li
                key={e.id}
                className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3"
              >
                <ExerciseRowContent exercise={e} />
                <span className="flex shrink-0 items-center gap-1">
                  {e.archivedAt ? <Badge variant="outline">Archived</Badge> : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${e.name}`}
                    onClick={() => {
                      setEditing(e);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={e.archivedAt ? `Restore ${e.name}` : `Archive ${e.name}`}
                    disabled={archive.isPending}
                    onClick={() => (e.archivedAt ? toggleArchive(e) : setConfirm(e))}
                  >
                    {e.archivedAt ? (
                      <ArchiveRestore aria-hidden="true" />
                    ) : (
                      <Archive aria-hidden="true" />
                    )}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
          {exercises.hasNextPage ? (
            <Button
              variant="outline"
              className="w-full sm:w-fit sm:justify-self-center"
              disabled={exercises.isFetchingNextPage}
              onClick={() => exercises.fetchNextPage()}
            >
              {exercises.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          ) : null}
        </>
      )}

      <ExerciseFormSheet open={formOpen} onOpenChange={setFormOpen} exercise={editing} shared />

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {confirm?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              It disappears from every user&apos;s exercise picker. Routines and past workouts that
              use it keep it, and you can restore it at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={archive.isPending}
              onClick={() => confirm && toggleArchive(confirm)}
            >
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
