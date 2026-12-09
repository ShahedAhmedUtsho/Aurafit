"use client";

import type { ExerciseDto } from "@aurafit/shared";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { ExerciseBrowser } from "@/components/exercises/exercise-browser";
import { ExerciseFormSheet } from "@/components/exercises/exercise-form-sheet";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

/**
 * Search the library and tap to add. Stays open so several exercises can be
 * added in a row; each tap is announced and shows a count on the row.
 */
export function ExercisePickerSheet({
  open,
  onOpenChange,
  onAdd,
  selectedCounts,
  totalSelected,
  full,
  fallbackFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (exercise: ExerciseDto) => void;
  selectedCounts: Map<string, number>;
  totalSelected: number;
  /** The routine already has the maximum number of exercises. */
  full: boolean;
  /**
   * Where focus goes on close if the button that opened the sheet is gone (the
   * "add your first exercise" button disappears once something is added).
   */
  fallbackFocus?: () => HTMLElement | null | undefined;
}) {
  const opener = useRef<Element | null>(null);
  const [creating, setCreating] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const add = (exercise: ExerciseDto) => {
    if (full) {
      setAnnouncement("This routine is full.");
      return;
    }
    onAdd(exercise);
    setAnnouncement(`${exercise.name} added.`);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="w-full gap-0 sm:max-w-lg"
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            if (opener.current?.isConnected) return;
            const target = fallbackFocus?.();
            if (!target) return;
            event.preventDefault();
            target.focus();
          }}
        >
          <SheetHeader className="border-b pr-12">
            <SheetTitle className="text-lg">Add exercises</SheetTitle>
            <SheetDescription>
              Tap an exercise to add it to the end of the routine.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-4">
            <ExerciseBrowser mode="pick" onSelect={add} selectedCounts={selectedCounts} />
            <div className="mt-6 flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
              <p>Can&apos;t find it?</p>
              <Button variant="outline" onClick={() => setCreating(true)}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Create custom exercise
              </Button>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
          <SheetFooter className="border-t">
            {full ? (
              <p className="text-center text-sm text-muted-foreground">
                This routine has the maximum number of exercises.
              </p>
            ) : null}
            <Button onClick={() => onOpenChange(false)}>
              Done{totalSelected ? ` · ${totalSelected} in routine` : ""}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <ExerciseFormSheet
        open={creating}
        onOpenChange={setCreating}
        onSaved={(exercise) => add(exercise)}
      />
    </>
  );
}
