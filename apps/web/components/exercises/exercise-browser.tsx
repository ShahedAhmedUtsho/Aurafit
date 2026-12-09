"use client";

import { EQUIPMENT, type Equipment, type ExerciseDto } from "@aurafit/shared";
import { cn } from "cn";
import { Check, Dumbbell, Plus, Search, SearchX } from "lucide-react";
import { useId, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { FilterChips } from "@/components/filter-chips";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  flattenPages,
  useExerciseSearch,
  useMuscleGroups,
  type ExerciseFilters,
} from "@/hooks/use-exercises";
import { EQUIPMENT_LABELS } from "@/lib/labels";
import { ExerciseRowContent } from "./exercise-row";

const SCOPES = [
  { value: "shared", label: "Library" },
  { value: "custom", label: "My exercises" },
] as const;

const EQUIPMENT_OPTIONS = EQUIPMENT.map((value) => ({ value, label: EQUIPMENT_LABELS[value] }));

/**
 * Search + filters + the paginated exercise list. The exercises page opens a
 * detail sheet on tap; the routine builder's picker adds the exercise.
 */
export function ExerciseBrowser({
  onSelect,
  mode = "browse",
  selectedCounts,
  autoFocus,
  emptyAction,
}: {
  onSelect: (exercise: ExerciseDto) => void;
  /** "pick" shows a + on each row and how many times it is already in the routine. */
  mode?: "browse" | "pick";
  selectedCounts?: Map<string, number>;
  autoFocus?: boolean;
  /** Shown in the empty state, e.g. a "Create custom exercise" button. */
  emptyAction?: React.ReactNode;
}) {
  const searchId = useId();
  const [search, setSearch] = useState("");
  const [muscleGroupId, setMuscleGroupId] = useState<string>();
  const [equipment, setEquipment] = useState<Equipment>();
  const [scope, setScope] = useState<ExerciseFilters["scope"]>("all");
  const debouncedSearch = useDebouncedValue(search, 300);

  const muscles = useMuscleGroups();
  const results = useExerciseSearch({ search: debouncedSearch, muscleGroupId, equipment, scope });
  const items = flattenPages(results.data?.pages);
  const total = results.data?.pages[0]?.meta.total;
  const filtered = Boolean(debouncedSearch.trim() || muscleGroupId || equipment || scope !== "all");

  return (
    <div className="grid gap-4">
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Search exercises
        </label>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={searchId}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Search exercises"
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus={autoFocus}
        />
      </div>

      <div className="grid gap-2">
        <FilterChips
          label="Source"
          options={[...SCOPES]}
          value={scope === "all" ? undefined : scope}
          onChange={(v) => setScope(v ?? "all")}
        />
        {muscles.data && muscles.data.length > 0 ? (
          <FilterChips
            label="Muscle group"
            allLabel="All muscles"
            options={muscles.data.map((m) => ({ value: m.id, label: m.name }))}
            value={muscleGroupId}
            onChange={setMuscleGroupId}
          />
        ) : null}
        <FilterChips
          label="Equipment"
          allLabel="All equipment"
          options={EQUIPMENT_OPTIONS}
          value={equipment}
          onChange={setEquipment}
        />
      </div>

      <p className="sr-only" aria-live="polite">
        {total === undefined ? "" : `${total} ${total === 1 ? "exercise" : "exercises"} found`}
      </p>

      {results.isPending ? (
        <ListSkeleton />
      ) : results.isError && items.length === 0 ? (
        <ErrorState message={results.error.message} onRetry={() => results.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={filtered ? SearchX : Dumbbell}
          title={filtered ? "No exercises match" : "No exercises yet"}
          description={
            filtered
              ? "Try another search or clear a filter."
              : "The exercise library is empty. Add your own exercise to get started."
          }
          action={emptyAction}
        />
      ) : (
        <div
          className={cn("grid gap-3 transition-opacity", results.isPlaceholderData && "opacity-60")}
        >
          {total !== undefined ? (
            <p className="text-sm text-muted-foreground" aria-hidden="true">
              {total} {total === 1 ? "exercise" : "exercises"}
            </p>
          ) : null}
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {items.map((exercise) => {
              const count = selectedCounts?.get(exercise.id) ?? 0;
              return (
                <li key={exercise.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(exercise)}
                    className="flex min-h-16 w-full items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                    aria-label={
                      mode === "pick"
                        ? `Add ${exercise.name}${count ? ` (in routine ${count}×)` : ""}`
                        : undefined
                    }
                  >
                    <ExerciseRowContent exercise={exercise} />
                    {mode === "pick" ? (
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-full border",
                          count
                            ? "border-primary bg-primary text-primary-foreground"
                            : "text-muted-foreground",
                        )}
                        aria-hidden="true"
                      >
                        {count ? (
                          count > 1 ? (
                            <span className="text-xs font-semibold">{count}×</span>
                          ) : (
                            <Check className="size-4" />
                          )
                        ) : (
                          <Plus className="size-4" />
                        )}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {results.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {results.error.message}
            </p>
          ) : null}
          {results.hasNextPage ? (
            <Button
              variant="outline"
              onClick={() => results.fetchNextPage()}
              disabled={results.isFetchingNextPage}
            >
              {results.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-px overflow-hidden rounded-xl border" aria-busy="true">
      <span className="sr-only">Loading exercises</span>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 bg-card px-4 py-3">
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
