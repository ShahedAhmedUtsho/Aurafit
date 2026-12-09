export interface TemplateExerciseSeed {
  exercise: string; // must match a name in EXERCISES
  sets: number;
  repMin: number;
  repMax: number;
  incrementKg: number;
  restSeconds: number;
}

export interface TemplateSeed {
  name: string;
  notes: string;
  exercises: TemplateExerciseSeed[];
}

// Increments follow the spec: 2.5 kg barbell, 2 kg dumbbell, 1.25 kg small isolation.
const t = (
  exercise: string,
  sets: number,
  repMin: number,
  repMax: number,
  incrementKg: number,
  restSeconds: number,
): TemplateExerciseSeed => ({ exercise, sets, repMin, repMax, incrementKg, restSeconds });

export const TEMPLATES: TemplateSeed[] = [
  {
    name: "Full Body A",
    notes: "Starter template. Alternate with Full Body B, 3 days a week (e.g. Mon/Wed/Fri).",
    exercises: [
      t("Barbell Back Squat", 3, 5, 8, 2.5, 180),
      t("Barbell Bench Press", 3, 6, 10, 2.5, 150),
      t("Barbell Row", 3, 8, 12, 2.5, 120),
      t("Dumbbell Lateral Raise", 2, 12, 15, 1.25, 60),
      t("Hanging Leg Raise", 2, 8, 15, 1.25, 60),
    ],
  },
  {
    name: "Full Body B",
    notes: "Starter template. Alternate with Full Body A, 3 days a week (e.g. Mon/Wed/Fri).",
    exercises: [
      t("Romanian Deadlift", 3, 8, 10, 2.5, 150),
      t("Overhead Press", 3, 6, 10, 2.5, 150),
      t("Lat Pulldown", 3, 8, 12, 2.5, 120),
      t("Leg Press", 3, 10, 15, 5, 120),
      t("Dumbbell Curl", 2, 10, 15, 1.25, 60),
    ],
  },
  {
    name: "Upper",
    notes: "Starter template. Pair with Lower, 4 days a week (Upper/Lower/rest/Upper/Lower).",
    exercises: [
      t("Barbell Bench Press", 3, 6, 10, 2.5, 150),
      t("One-Arm Dumbbell Row", 3, 8, 12, 2, 90),
      t("Dumbbell Shoulder Press", 3, 8, 12, 2, 90),
      t("Lat Pulldown", 3, 10, 12, 2.5, 90),
      t("Triceps Pushdown", 2, 10, 15, 1.25, 60),
      t("Dumbbell Curl", 2, 10, 15, 1.25, 60),
    ],
  },
  {
    name: "Lower",
    notes: "Starter template. Pair with Upper, 4 days a week (Upper/Lower/rest/Upper/Lower).",
    exercises: [
      t("Barbell Back Squat", 3, 5, 8, 2.5, 180),
      t("Romanian Deadlift", 3, 8, 10, 2.5, 150),
      t("Leg Press", 3, 10, 15, 5, 120),
      t("Seated Leg Curl", 3, 10, 15, 1.25, 75),
      t("Standing Calf Raise", 3, 10, 15, 2.5, 60),
    ],
  },
  {
    name: "Push",
    notes: "Starter template. Push/Pull/Legs, 3 or 6 days a week.",
    exercises: [
      t("Barbell Bench Press", 3, 6, 10, 2.5, 150),
      t("Incline Dumbbell Press", 3, 8, 12, 2, 90),
      t("Overhead Press", 3, 6, 10, 2.5, 150),
      t("Cable Lateral Raise", 3, 12, 15, 1.25, 60),
      t("Triceps Pushdown", 3, 10, 15, 1.25, 60),
    ],
  },
  {
    name: "Pull",
    notes: "Starter template. Push/Pull/Legs, 3 or 6 days a week.",
    exercises: [
      t("Pull-Up", 3, 6, 10, 2.5, 150),
      t("Barbell Row", 3, 8, 12, 2.5, 120),
      t("Face Pull", 3, 12, 15, 1.25, 60),
      t("Hammer Curl", 3, 10, 12, 2, 60),
      t("Dumbbell Curl", 2, 10, 15, 1.25, 60),
    ],
  },
  {
    name: "Legs",
    notes: "Starter template. Push/Pull/Legs, 3 or 6 days a week.",
    exercises: [
      t("Barbell Back Squat", 3, 5, 8, 2.5, 180),
      t("Romanian Deadlift", 3, 8, 10, 2.5, 150),
      t("Bulgarian Split Squat", 3, 8, 12, 2, 90),
      t("Leg Extension", 3, 12, 15, 1.25, 60),
      t("Lying Leg Curl", 3, 10, 15, 1.25, 60),
      t("Seated Calf Raise", 3, 12, 15, 2.5, 60),
    ],
  },
];
