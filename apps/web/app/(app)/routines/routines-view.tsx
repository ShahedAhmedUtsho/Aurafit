"use client";

import type { RoutineDto } from "@aurafit/shared";
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Copy,
  EllipsisVertical,
  LayoutTemplate,
  ListChecks,
  Pencil,
  Play,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { RoutineCard, RoutineCardSkeleton } from "@/components/routines/routine-card";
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
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useArchiveRoutine,
  useCopyTemplate,
  useDuplicateRoutine,
  useRestoreRoutine,
  useRoutineList,
  useStartRoutine,
  useTemplates,
} from "@/hooks/use-routines";

type Tab = "mine" | "templates";

export function RoutinesView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab: Tab = searchParams.get("tab") === "templates" ? "templates" : "mine";

  const setTab = (next: string) => {
    router.replace(next === "templates" ? "/routines?tab=templates" : "/routines", {
      scroll: false,
    });
  };

  return (
    <>
      <PageHeader
        title="Routines"
        description="Your plans: exercises, sets, rep ranges and rest."
        action={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/exercises">
                <BookOpen data-icon="inline-start" aria-hidden="true" />
                Exercises
              </Link>
            </Button>
            <Button asChild>
              <Link href="/routines/new">
                <Plus data-icon="inline-start" aria-hidden="true" />
                New routine
              </Link>
            </Button>
          </div>
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4 w-full sm:w-fit">
          <TabsTrigger value="mine" className="flex-1 sm:flex-none">
            My routines
          </TabsTrigger>
          <TabsTrigger value="templates" className="flex-1 sm:flex-none">
            Browse templates
          </TabsTrigger>
        </TabsList>
        <TabsContent value="mine">
          <MyRoutines onBrowseTemplates={() => setTab("templates")} />
        </TabsContent>
        <TabsContent value="templates">
          <Templates onCopied={() => setTab("mine")} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
      <span className="sr-only">Loading routines</span>
      <RoutineCardSkeleton />
      <RoutineCardSkeleton />
    </div>
  );
}

function MyRoutines({ onBrowseTemplates }: { onBrowseTemplates: () => void }) {
  const [showArchived, setShowArchived] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<RoutineDto | null>(null);
  const list = useRoutineList(showArchived);
  const start = useStartRoutine();
  const duplicate = useDuplicateRoutine();
  const archive = useArchiveRoutine();
  const restore = useRestoreRoutine();

  const routines = list.data?.pages.flatMap((p) => p.items) ?? [];

  const onArchive = async () => {
    if (!archiveTarget) return;
    const target = archiveTarget;
    try {
      await archive.mutateAsync(target.id);
      toast.success(`${target.name} archived`, {
        duration: 10_000,
        action: {
          label: "Undo",
          onClick: () =>
            restore.mutate(target.id, {
              onSuccess: () => toast.success(`${target.name} restored`),
              onError: (err) => toast.error(err.message),
            }),
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not archive the routine");
    }
  };

  const onDuplicate = (routine: RoutineDto) =>
    duplicate.mutate(routine.id, {
      onSuccess: (copy) => toast.success(`Created ${copy.name}`),
      onError: (err) => toast.error(err.message),
    });

  const onRestore = (routine: RoutineDto) =>
    restore.mutate(routine.id, {
      onSuccess: () => toast.success(`${routine.name} restored`),
      onError: (err) => toast.error(err.message),
    });

  let body: React.ReactNode;
  if (list.isPending) body = <SkeletonGrid />;
  else if (list.isError)
    body = <ErrorState message={list.error.message} onRetry={() => list.refetch()} />;
  else if (routines.length === 0)
    body = (
      <EmptyState
        icon={ListChecks}
        title="No routines yet"
        description="Build your own, or copy a starter template and change it to fit you."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/routines/new">
                <Plus data-icon="inline-start" aria-hidden="true" />
                New routine
              </Link>
            </Button>
            <Button variant="outline" onClick={onBrowseTemplates}>
              <LayoutTemplate data-icon="inline-start" aria-hidden="true" />
              Browse templates
            </Button>
          </div>
        }
      />
    );
  else
    body = (
      <div className="grid gap-4 md:grid-cols-2">
        {routines.map((routine) => {
          const archived = Boolean(routine.archivedAt);
          return (
            <RoutineCard
              key={routine.id}
              routine={routine}
              actions={
                archived ? (
                  <Button
                    variant="outline"
                    onClick={() => onRestore(routine)}
                    disabled={restore.isPending}
                  >
                    <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
                    Restore
                  </Button>
                ) : (
                  <>
                    <Button
                      onClick={() => start.mutate(routine)}
                      disabled={start.isPending || routine.exercises.length === 0}
                      className="flex-1 sm:flex-none"
                    >
                      <Play data-icon="inline-start" aria-hidden="true" />
                      {start.isPending && start.variables?.id === routine.id
                        ? "Starting…"
                        : "Start"}
                    </Button>
                    <Button variant="outline" asChild className="flex-1 sm:flex-none">
                      <Link href={`/routines/${routine.id}/edit`}>
                        <Pencil data-icon="inline-start" aria-hidden="true" />
                        Edit
                      </Link>
                    </Button>
                  </>
                )
              }
              menu={
                archived ? undefined : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="-mt-2 -mr-2"
                        aria-label={`More actions for ${routine.name}`}
                      >
                        <EllipsisVertical aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        className="min-h-11 md:min-h-8"
                        onSelect={() => onDuplicate(routine)}
                      >
                        <Copy aria-hidden="true" />
                        Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        className="min-h-11 md:min-h-8"
                        onSelect={() => setArchiveTarget(routine)}
                      >
                        <Archive aria-hidden="true" />
                        Archive
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
              }
            />
          );
        })}
      </div>
    );

  return (
    <div className="grid gap-4">
      {body}
      {list.hasNextPage ? (
        <Button
          variant="outline"
          onClick={() => list.fetchNextPage()}
          disabled={list.isFetchingNextPage}
        >
          {list.isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
      {!list.isPending && !list.isError ? (
        <Button
          variant="ghost"
          className="w-fit justify-self-center text-muted-foreground"
          aria-pressed={showArchived}
          onClick={() => setShowArchived((v) => !v)}
        >
          {showArchived ? "Hide archived routines" : "Show archived routines"}
        </Button>
      ) : null}

      <AlertDialog open={archiveTarget !== null} onOpenChange={(o) => !o && setArchiveTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {archiveTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              It leaves your routine list. Workouts you logged with it stay in your history, and you
              can restore it any time from “Show archived routines”.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onArchive}>
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Templates({ onCopied }: { onCopied: () => void }) {
  const router = useRouter();
  const templates = useTemplates();
  const copy = useCopyTemplate();
  const items = templates.data?.pages.flatMap((p) => p.items) ?? [];

  const onCopy = (template: RoutineDto) =>
    copy.mutate(template.id, {
      onSuccess: (routine) => {
        onCopied();
        toast.success(`${routine.name} added to your routines`, {
          action: {
            label: "Edit",
            onClick: () => router.push(`/routines/${routine.id}/edit`),
          },
        });
      },
      onError: (err) => toast.error(err.message),
    });

  if (templates.isPending) return <SkeletonGrid />;
  if (templates.isError)
    return <ErrorState message={templates.error.message} onRetry={() => templates.refetch()} />;
  if (items.length === 0)
    return (
      <EmptyState
        icon={LayoutTemplate}
        title="No templates yet"
        description="Starter templates will show up here when they are published."
      />
    );

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((template) => (
          <RoutineCard
            key={template.id}
            routine={template}
            actions={
              <Button
                variant="outline"
                onClick={() => onCopy(template)}
                disabled={copy.isPending}
                className="flex-1 sm:flex-none"
              >
                <Copy data-icon="inline-start" aria-hidden="true" />
                {copy.isPending && copy.variables === template.id
                  ? "Copying…"
                  : "Copy to my routines"}
              </Button>
            }
          />
        ))}
      </div>
      {templates.hasNextPage ? (
        <Button
          variant="outline"
          onClick={() => templates.fetchNextPage()}
          disabled={templates.isFetchingNextPage}
        >
          {templates.isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </div>
  );
}
