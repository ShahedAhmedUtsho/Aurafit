"use client";

import type { ActiveWorkoutExerciseDto, SetDto } from "@aurafit/shared";
import { cn } from "cn";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Circle,
  CircleCheck,
  EllipsisVertical,
  Lightbulb,
  Loader2,
  Plus,
  StickyNote,
  Trash2,
  Trophy,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import {
  useCompleteSet,
  useDeleteSet,
  useUpdateExerciseNotes,
  useUpdateSet,
} from "@/hooks/use-active-workout";
import { EQUIPMENT_LABELS, formatRest, usesReps } from "@/lib/labels";
import {
  plannedFor,
  prefill,
  setPlanned,
  type PlannedSet,
  type StoredPlanned,
} from "@/lib/workout/drafts";
import { formatSet, PR_LABELS } from "@/lib/workout/format";
import { primeAlertSound, startRest } from "@/lib/workout/rest-timer";
import type { WeightUnit } from "@/lib/units";
import { SetEditor, type SetValues } from "./set-editor";

type Open = { kind: "planned"; key: string } | { kind: "logged"; id: string } | { kind: "none" };

const valuesOf = (s: SetDto | PlannedSet): SetValues => ({
  setType: s.setType,
  weightKg: s.weightKg,
  reps: s.reps,
  durationSeconds: s.durationSeconds,
  distanceMeters: s.distanceMeters,
  rpe: s.rpe,
});

export function ExerciseCard({
  workoutId,
  exercise,
  planned: storedPlanned,
  index,
  total,
  unit,
  defaultRestSeconds,
  defaultIncrementKg,
  onMove,
  onRemove,
  current,
}: {
  workoutId: string;
  exercise: ActiveWorkoutExerciseDto;
  planned: StoredPlanned | undefined;
  index: number;
  total: number;
  unit: WeightUnit;
  defaultRestSeconds: number;
  defaultIncrementKg: number;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  /** The exercise being worked on now: its next set opens by itself. */
  current: boolean;
}) {
  const uid = useId();
  const { exercise: info, target } = exercise;
  const planned = plannedFor(exercise, storedPlanned);
  const logged = [...exercise.sets].sort((a, b) => a.position - b.position);
  const restSeconds = target?.restSeconds ?? defaultRestSeconds;
  const incrementKg = target?.incrementKg ?? defaultIncrementKg;

  const completeSet = useCompleteSet();
  const updateSet = useUpdateSet();
  const deleteSet = useDeleteSet();
  const updateNotes = useUpdateExerciseNotes();

  const [open, setOpen] = useState<Open | null>(null); // null = "the next planned set"
  const [editValues, setEditValues] = useState<SetValues | null>(null);
  const [showReason, setShowReason] = useState(false);
  const [notesOpen, setNotesOpen] = useState(Boolean(exercise.notes));
  const [confirmRemove, setConfirmRemove] = useState(false);

  const effectiveOpen: Open =
    open ?? (current && planned[0] ? { kind: "planned", key: planned[0].key } : { kind: "none" });

  // Completing, saving or removing a set replaces the editor that had focus. For
  // keyboard users, focus then moves to the next set's first field (or "Add set")
  // instead of falling back to the top of the page. Not for taps: focusing an
  // input would pop up the phone keyboard.
  const setsRef = useRef<HTMLOListElement>(null);
  const addSetRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const keepKeyboardFocus = () => {
    const active = document.activeElement;
    refocus.current = Boolean(
      active && setsRef.current?.contains(active) && active.matches(":focus-visible"),
    );
  };
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    const next =
      setsRef.current?.querySelector<HTMLElement>("input:not([disabled])") ?? addSetRef.current;
    next?.focus();
  });

  const savePlanned = (next: PlannedSet[]) =>
    setPlanned(workoutId, exercise.id, next, exercise.sets.length);

  // ─── Actions ───────────────────────────────────────────────────────────────
  const complete = (row: PlannedSet) => {
    primeAlertSound();
    keepKeyboardFocus();
    completeSet.mutate({ workoutId, exercise, row, plannedBefore: planned });
    startRest(restSeconds, info.name);
    setOpen(null); // move on to the next planned set
  };

  const addPlanned = () => {
    const previous = planned.at(-1) ?? logged.at(-1) ?? null;
    const row = prefill(exercise, logged.length + planned.length, previous);
    // A copy of the last set (type and values) is what people usually want next.
    if (previous) Object.assign(row, { ...valuesOf(previous), rpe: null });
    savePlanned([...planned, row]);
    setOpen({ kind: "planned", key: row.key });
  };

  const openLogged = (set: SetDto) => {
    if (set.id.startsWith("temp-")) return; // still saving
    setEditValues(valuesOf(set));
    setOpen({ kind: "logged", id: set.id });
  };

  const saveLogged = (set: SetDto) => {
    if (!editValues) return;
    keepKeyboardFocus();
    updateSet.mutate({
      workoutId,
      weId: exercise.id,
      setId: set.id,
      input: { ...editValues, completed: true },
    });
    if (!set.completedAt) startRest(restSeconds, info.name);
    setOpen(null);
  };

  const removeLogged = (set: SetDto) => {
    keepKeyboardFocus();
    deleteSet.mutate({ workoutId, weId: exercise.id, setId: set.id });
    setOpen(null);
  };

  // ─── Rows ──────────────────────────────────────────────────────────────────
  // "W" for warm-ups, "D" for drop sets, working sets numbered 1, 2, 3…
  const badges = [...logged, ...planned].reduce<{ list: string[]; n: number }>(
    (acc, s) => {
      if (s.setType === "WARMUP") acc.list.push("W");
      else if (s.setType === "DROP") acc.list.push("D");
      else acc.list.push(String(++acc.n));
      return acc;
    },
    { list: [], n: 0 },
  ).list;

  const lastTimeText = exercise.lastTime
    ? exercise.lastTime.sets
        .map((s) => `${s.setType === "WARMUP" ? "W " : ""}${formatSet(info.type, s, unit)}`)
        .join(", ")
    : null;

  const suggestion = target?.suggestion;
  const repText =
    target && usesReps(info.type)
      ? target.repMin === target.repMax
        ? `${target.repMin}`
        : `${target.repMin}–${target.repMax}`
      : null;

  return (
    <article aria-labelledby={`${uid}-name`} className="overflow-hidden rounded-xl border bg-card">
      <header className="flex items-start gap-2 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 id={`${uid}-name`} className="text-lg font-semibold leading-tight">
            {info.name}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {EQUIPMENT_LABELS[info.equipment]}
            {target ? ` · ${target.sets} × ${repText ?? "sets"}` : ""}
            {` · rest ${formatRest(restSeconds)}`}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="-mt-1 -mr-2"
              aria-label={`Options for ${info.name}`}
            >
              <EllipsisVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              className="min-h-11 md:min-h-8"
              disabled={index === 0}
              onSelect={() => onMove(-1)}
            >
              <ArrowUp aria-hidden="true" />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-11 md:min-h-8"
              disabled={index === total - 1}
              onSelect={() => onMove(1)}
            >
              <ArrowDown aria-hidden="true" />
              Move down
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-11 md:min-h-8" onSelect={() => setNotesOpen(true)}>
              <StickyNote aria-hidden="true" />
              {exercise.notes ? "Edit note" : "Add note"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              className="min-h-11 md:min-h-8"
              onSelect={() => (logged.length > 0 ? setConfirmRemove(true) : onRemove())}
            >
              <Trash2 aria-hidden="true" />
              Remove exercise
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="grid gap-3 px-4 pb-4">
        {/* Last time and the suggestion */}
        <div className="grid gap-2 text-sm">
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">Last time</span>
            {exercise.lastTime ? (
              <>
                {" "}
                <span className="whitespace-nowrap">
                  (
                  {new Date(exercise.lastTime.date).toLocaleDateString([], {
                    month: "short",
                    day: "numeric",
                  })}
                  )
                </span>
                : {lastTimeText}
              </>
            ) : (
              ": first time doing this one"
            )}
          </p>
          {suggestion ? (
            <div className="rounded-lg bg-muted/70">
              <button
                type="button"
                aria-expanded={showReason}
                aria-controls={`${uid}-reason`}
                onClick={() => setShowReason((v) => !v)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Lightbulb className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="flex-1">{suggestion.label}</span>
                <span className="text-xs font-normal text-muted-foreground">Why?</span>
                <ChevronDown
                  className={cn("size-4 shrink-0 transition-transform", showReason && "rotate-180")}
                  aria-hidden="true"
                />
              </button>
              <div
                id={`${uid}-reason`}
                hidden={!showReason}
                className="px-3 pb-3 text-muted-foreground"
              >
                <p>{suggestion.reason}</p>
                {suggestion.note ? <p className="mt-1">{suggestion.note}</p> : null}
              </div>
            </div>
          ) : null}
        </div>

        {/* Notes */}
        {notesOpen ? (
          <div className="grid gap-1.5">
            <label htmlFor={`${uid}-notes`} className="text-sm font-medium">
              Note
            </label>
            <Textarea
              id={`${uid}-notes`}
              rows={2}
              maxLength={500}
              defaultValue={exercise.notes ?? ""}
              placeholder="Seat height, grip, how it felt…"
              onBlur={(e) => {
                const notes = e.target.value.trim() || null;
                if (notes !== exercise.notes) {
                  updateNotes.mutate({ workoutId, weId: exercise.id, notes });
                }
                if (!notes) setNotesOpen(false);
              }}
            />
          </div>
        ) : null}

        {/* Sets */}
        <ol ref={setsRef} className="grid gap-2" aria-label={`Sets for ${info.name}`}>
          {logged.map((set, i) => {
            const badge = badges[i]!;
            const isOpen = effectiveOpen.kind === "logged" && effectiveOpen.id === set.id;
            const saving = set.id.startsWith("temp-");
            return (
              <li key={set.id}>
                {isOpen && editValues ? (
                  <SetEditor
                    type={info.type}
                    values={editValues}
                    onChange={(p) => setEditValues((v) => (v ? { ...v, ...p } : v))}
                    unit={unit}
                    incrementKg={incrementKg}
                    mode={set.completedAt ? "edit" : "plan"}
                    onSubmit={() => saveLogged(set)}
                    onDelete={() => removeLogged(set)}
                  />
                ) : (
                  <SetRow
                    badge={badge}
                    text={formatSet(info.type, set, unit)}
                    rpe={set.rpe}
                    done={Boolean(set.completedAt)}
                    saving={saving}
                    records={set.personalRecords}
                    onClick={() => openLogged(set)}
                  />
                )}
              </li>
            );
          })}
          {planned.map((row, i) => {
            const badge = badges[logged.length + i]!;
            const isOpen = effectiveOpen.kind === "planned" && effectiveOpen.key === row.key;
            return (
              <li key={row.key}>
                {isOpen ? (
                  <SetEditor
                    type={info.type}
                    values={valuesOf(row)}
                    onChange={(p) =>
                      savePlanned(planned.map((r) => (r.key === row.key ? { ...r, ...p } : r)))
                    }
                    unit={unit}
                    incrementKg={incrementKg}
                    mode="plan"
                    onSubmit={() => complete(row)}
                    onDelete={() => {
                      keepKeyboardFocus();
                      savePlanned(planned.filter((r) => r.key !== row.key));
                      setOpen(null);
                    }}
                  />
                ) : (
                  <SetRow
                    badge={badge}
                    text={formatSet(info.type, row, unit)}
                    rpe={row.rpe}
                    done={false}
                    onClick={() => setOpen({ kind: "planned", key: row.key })}
                  />
                )}
              </li>
            );
          })}
        </ol>

        <Button
          ref={addSetRef}
          type="button"
          variant="outline"
          className="border-dashed"
          onClick={addPlanned}
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          Add set
        </Button>
      </div>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {info.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The {logged.length} {logged.length === 1 ? "set" : "sets"} you logged for it in this
              workout will be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onRemove}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}

/** A closed set: number, values, PR badge, and done state. Tap to open it. */
function SetRow({
  badge,
  text,
  rpe,
  done,
  saving,
  records = [],
  onClick,
}: {
  badge: string;
  text: string;
  rpe: number | null;
  done: boolean;
  saving?: boolean;
  records?: SetDto["personalRecords"];
  onClick: () => void;
}) {
  const kind = badge === "W" ? "Warm-up set" : badge === "D" ? "Drop set" : `Set ${badge}`;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${kind}: ${text}${rpe ? `, RPE ${rpe}` : ""}. ${done ? "Done" : "Not done yet"}${
        records.length ? `. New record: ${records.map((r) => PR_LABELS[r]).join(", ")}` : ""
      }. Tap to ${done ? "edit" : "open"}.`}
      className={cn(
        "flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
        done ? "border-transparent bg-success/10" : "bg-background hover:bg-muted/60",
      )}
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
          badge === "W" || badge === "D" ? "bg-muted text-muted-foreground" : "bg-secondary",
        )}
        aria-hidden="true"
      >
        {badge}
      </span>
      <span
        className={cn("flex-1 font-medium tabular-nums", !done && "text-muted-foreground")}
        aria-hidden="true"
      >
        {text}
        {rpe ? <span className="ml-2 text-xs text-muted-foreground">RPE {rpe}</span> : null}
      </span>
      {records.length > 0 ? (
        <Badge className="gap-1" aria-hidden="true">
          <Trophy aria-hidden="true" />
          PR
        </Badge>
      ) : null}
      <span aria-hidden="true">
        {saving ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : done ? (
          <CircleCheck className="size-5 text-success" />
        ) : (
          <Circle className="size-5 text-muted-foreground/60" />
        )}
      </span>
    </button>
  );
}
