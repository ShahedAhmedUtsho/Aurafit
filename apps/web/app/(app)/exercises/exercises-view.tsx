"use client";

import type { ExerciseDto } from "@aurafit/shared";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ExerciseBrowser } from "@/components/exercises/exercise-browser";
import { ExerciseDetailSheet } from "@/components/exercises/exercise-detail-sheet";
import { ExerciseFormSheet } from "@/components/exercises/exercise-form-sheet";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";

export function ExercisesView() {
  const [selected, setSelected] = useState<ExerciseDto | null>(null);
  const [form, setForm] = useState<{ open: boolean; exercise?: ExerciseDto }>({ open: false });

  const newButton = (
    <Button onClick={() => setForm({ open: true })}>
      <Plus data-icon="inline-start" aria-hidden="true" />
      New exercise
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Exercises"
        description="The shared library plus the exercises you've added."
        action={newButton}
      />
      <ExerciseBrowser onSelect={setSelected} emptyAction={newButton} />
      <ExerciseDetailSheet
        exercise={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        onEdit={(exercise) => {
          setSelected(null);
          setForm({ open: true, exercise });
        }}
      />
      <ExerciseFormSheet
        open={form.open}
        exercise={form.exercise}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
      />
    </>
  );
}
