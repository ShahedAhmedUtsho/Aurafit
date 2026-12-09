/**
 * The progressive-overload engine and personal-record (PR) rules.
 *
 * Pure functions only: no database, no clock. Everything here is unit tested
 * in tests/progression.test.ts. The rules follow docs/SPEC.md
 * ("Progressive overload rules") with these readings:
 *
 * - Only completed WORKING sets count. Warm-ups are preparation and drop sets
 *   are deliberate extra fatigue, so neither says anything about strength.
 * - The reference weight is the heaviest working weight last session.
 * - Weight goes up only after the full workload: at least the target number of
 *   sets, all at the same weight, all at the top of the range. Skipping a set
 *   blocks an increase but is never counted as failing one.
 * - A deload always drops at least one increment, so a light weight never
 *   rounds back up to itself.
 */
import type { ExerciseType, PersonalRecordType, SetType, Suggestion } from "@aurafit/shared";

export const DELOAD_FACTOR = 0.9;
export const TIMED_STEP_SECONDS = 5;
/** Epley gets unreliable above this many reps. */
export const E1RM_MAX_REPS = 12;

export interface EngineSet {
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  rpe: number | null;
  completed: boolean;
}

/** One past session of the exercise. */
export interface EngineSession {
  sets: EngineSet[];
  /** Timed exercises: the target time that session was aiming for, if known. */
  targetDurationSeconds?: number | null;
}

export interface EngineTargets {
  sets: number;
  /** For timed exercises repMin is read as the starting target in seconds. */
  repMin: number;
  repMax: number;
  incrementKg: number;
}

export interface SuggestInput {
  type: ExerciseType;
  targets: EngineTargets;
  /** Most recent session first. Sessions with no usable working sets are skipped. */
  history: EngineSession[];
}

// ─── Number helpers ──────────────────────────────────────────────────────────

const EPSILON = 1e-9;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Rounds to the nearest multiple of the increment. Exact halves round down (the safer side). */
export function roundToIncrement(valueKg: number, incrementKg: number): number {
  if (incrementKg <= 0) return round2(valueKg);
  const steps = valueKg / incrementKg;
  const lower = Math.floor(steps + EPSILON);
  const fraction = steps - lower;
  const rounded = fraction > 0.5 + EPSILON ? lower + 1 : lower;
  return round2(rounded * incrementKg);
}

/** Weight × 0.9, rounded to the increment, but always at least one increment lighter. */
export function deloadWeight(weightKg: number, incrementKg: number): number {
  const rounded = roundToIncrement(weightKg * DELOAD_FACTOR, incrementKg);
  return Math.max(0, Math.min(rounded, round2(weightKg - incrementKg)));
}

/**
 * Estimated one-rep max (Epley), for 1–12 reps only; null otherwise.
 * A single is returned as lifted: Epley would add 3.3% to a weight that was
 * actually lifted once, which overstates it.
 */
export function estimateOneRepMax(weightKg: number | null, reps: number | null): number | null {
  if (weightKg == null || reps == null) return null;
  if (!(weightKg > 0) || reps < 1 || reps > E1RM_MAX_REPS) return null;
  if (reps === 1) return round2(weightKg);
  return round2(weightKg * (1 + reps / 30));
}

const kg = (n: number) => `${round2(n)} kg`;

// ─── Suggestions ─────────────────────────────────────────────────────────────

interface RepSet {
  weightKg: number;
  reps: number;
  rpe: number | null;
}

function repWorkingSets(session: EngineSession, type: ExerciseType): RepSet[] {
  const isBodyweight = type === "BODYWEIGHT_REPS";
  const result: RepSet[] = [];
  for (const s of session.sets) {
    if (!s.completed || s.setType !== "WORKING" || s.reps == null) continue;
    // For bodyweight exercises weightKg is added load (belt or vest); none means 0.
    const weightKg = s.weightKg ?? (isBodyweight ? 0 : null);
    if (weightKg == null) continue;
    result.push({ weightKg, reps: s.reps, rpe: s.rpe });
  }
  return result;
}

function suggestion(
  partial: Pick<Suggestion, "kind" | "label" | "reason"> & Partial<Suggestion>,
): Suggestion {
  return {
    suggestedWeightKg: null,
    suggestedReps: [],
    suggestedDurationSeconds: [],
    note: null,
    ...partial,
  };
}

const fill = (count: number, value: number) => Array.from({ length: count }, () => value);

export function suggestNext({ type, targets, history }: SuggestInput): Suggestion {
  switch (type) {
    case "WEIGHT_REPS":
    case "BODYWEIGHT_REPS":
      return suggestReps(type, targets, history);
    case "DURATION":
      return suggestTimed(targets, history);
    case "DISTANCE_TIME":
      return suggestion({
        kind: "LAST_TIME_ONLY",
        label: "Last time",
        reason: "Cardio has no automatic suggestion. Use last time as a guide.",
      });
  }
}

function suggestReps(
  type: "WEIGHT_REPS" | "BODYWEIGHT_REPS",
  targets: EngineTargets,
  history: EngineSession[],
): Suggestion {
  const { repMin, repMax, incrementKg } = targets;
  const isBodyweight = type === "BODYWEIGHT_REPS";
  const sessions = history.map((s) => repWorkingSets(s, type)).filter((s) => s.length > 0);
  const last = sessions[0];

  // Rule 1: no history.
  if (!last) {
    return suggestion({
      kind: "FIRST_TIME",
      label: "First time.",
      suggestedReps: fill(targets.sets, repMin),
      note: isBodyweight
        ? `Aim for ${repMin} clean reps per set. If that is too hard, start with an easier variation.`
        : `Pick a weight you can lift for ${repMin} reps with good form and 2–3 reps left in reserve.`,
      reason: "No history for this exercise yet.",
    });
  }

  const weight = Math.max(...last.map((s) => s.weightKg));
  const load = (w: number) =>
    isBodyweight ? (w > 0 ? `bodyweight + ${kg(w)}` : "bodyweight") : kg(w);
  // A bodyweight set with no added load has no weight to suggest.
  const weightOut = (w: number) => (isBodyweight && w === 0 ? null : w);
  const repsOf = (i: number) => last[i]?.reps;

  const below = last.filter((s) => s.reps < repMin);
  const allTop = last.every((s) => s.reps >= repMax);
  const sameWeight = last.every((s) => s.weightKg === weight);
  const enoughSets = last.length >= targets.sets;

  if (below.length > 0) {
    const previous = sessions[1];
    const failedTwice = previous?.some((s) => s.reps < repMin) ?? false;

    // Rule 5: rule 4 in each of the last 2 sessions.
    if (failedTwice) {
      const reason = `Some sets fell below ${repMin} reps in each of the last 2 sessions.`;
      if (isBodyweight && weight === 0) {
        return suggestion({
          kind: "REPEAT",
          label: "Repeat.",
          suggestedReps: fill(targets.sets, repMin),
          note: "There is no weight to take off. Use an easier variation or assistance (for example knee push-ups or a band) and build back up.",
          reason,
        });
      }
      const deloaded = deloadWeight(weight, incrementKg);
      return suggestion({
        kind: "DELOAD",
        label: "Deload 10%.",
        suggestedWeightKg: weightOut(deloaded),
        suggestedReps: fill(targets.sets, repMin),
        note: "A lighter session lets you recover and come back stronger.",
        reason: `${reason} ${load(weight)} → ${load(deloaded)}.`,
      });
    }

    // Rule 4: keep the weight; failed sets aim for the bottom, the rest repeat.
    return suggestion({
      kind: "REPEAT",
      label: "Repeat.",
      suggestedWeightKg: weightOut(weight),
      suggestedReps: Array.from({ length: targets.sets }, (_, i) => {
        const reps = repsOf(i);
        return reps == null || reps < repMin ? repMin : Math.min(reps, repMax);
      }),
      reason: `${below.length} of ${last.length} sets fell below ${repMin} reps at ${load(weight)}.`,
    });
  }

  if (allTop) {
    if (sameWeight && enoughSets) {
      const reason = `All ${last.length} sets reached ${repMax} reps at ${load(weight)}.`;

      if (isBodyweight && weight === 0) {
        return suggestion({
          kind: "ADD_LOAD_OR_VARIATION",
          label: "Add weight or a harder variation.",
          suggestedWeightKg: incrementKg,
          suggestedReps: fill(targets.sets, repMin),
          note: `Add ${kg(incrementKg)} with a dip belt or weight vest, or move to a harder variation, and start again at ${repMin} reps.`,
          reason,
        });
      }

      // Rule 2 (and rule 6: still increase after max effort, but say so).
      const lastSetMaxEffort = last[last.length - 1]?.rpe === 10;
      return suggestion({
        kind: "INCREASE_WEIGHT",
        label: "Increase weight.",
        suggestedWeightKg: round2(weight + incrementKg),
        suggestedReps: fill(targets.sets, repMin),
        note: lastSetMaxEffort ? "Last set was max effort." : null,
        reason,
      });
    }

    // Every set hit the top, but the workload was not complete.
    return suggestion({
      kind: "REPEAT",
      label: "Repeat.",
      suggestedWeightKg: weightOut(weight),
      suggestedReps: fill(targets.sets, repMax),
      note: !enoughSets
        ? `Complete all ${targets.sets} sets at ${load(weight)} before adding weight.`
        : `Do every set at ${load(weight)} before adding weight.`,
      reason: !enoughSets
        ? `${last.length} of ${targets.sets} sets were done last time.`
        : "Last time the sets were done at different weights.",
    });
  }

  // Rule 3: all sets at least at the bottom; add a rep to each set below the top.
  const atTop = last.filter((s) => s.reps >= repMax).length;
  return suggestion({
    kind: "ADD_REP",
    label: "Add a rep.",
    suggestedWeightKg: weightOut(weight),
    suggestedReps: Array.from({ length: targets.sets }, (_, i) => {
      const reps = repsOf(i);
      return reps == null ? repMin : Math.min(repMax, reps + (reps < repMax ? 1 : 0));
    }),
    reason: `All sets reached at least ${repMin} reps at ${load(weight)}; ${atTop} of ${last.length} reached ${repMax}.`,
  });
}

function suggestTimed(targets: EngineTargets, history: EngineSession[]): Suggestion {
  const sessions = history
    .map((session) => ({
      target: session.targetDurationSeconds ?? null,
      durations: session.sets
        .filter((s) => s.completed && s.setType === "WORKING" && s.durationSeconds != null)
        .map((s) => s.durationSeconds as number),
    }))
    .filter((s) => s.durations.length > 0);
  const last = sessions[0];

  if (!last) {
    return suggestion({
      kind: "FIRST_TIME",
      label: "First time.",
      suggestedDurationSeconds: fill(targets.sets, targets.repMin),
      note: "Hold with good form; stop when your form breaks, not when it hurts.",
      reason: "No history for this exercise yet.",
    });
  }

  const target = last.target ?? targets.repMin;
  const reached = last.durations.filter((d) => d >= target).length;

  if (last.durations.length >= targets.sets && reached === last.durations.length) {
    const next = target + TIMED_STEP_SECONDS;
    return suggestion({
      kind: "INCREASE_TIME",
      label: `Add ${TIMED_STEP_SECONDS} seconds.`,
      suggestedDurationSeconds: fill(targets.sets, next),
      reason: `All ${last.durations.length} sets reached ${target} s.`,
    });
  }

  return suggestion({
    kind: "REPEAT",
    label: "Repeat.",
    suggestedDurationSeconds: fill(targets.sets, target),
    reason: `${reached} of ${targets.sets} sets reached ${target} s.`,
  });
}

// ─── Personal records ────────────────────────────────────────────────────────

export interface PrSet {
  setLogId: string;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  completed: boolean;
}

export interface PrCandidate {
  type: PersonalRecordType;
  value: number;
  /** Set for MAX_REPS_AT_WEIGHT: the weight the reps were done at. */
  weightKg: number | null;
}

export interface PrRecord extends PrCandidate {
  setLogId: string;
  /** null = the first time (a baseline, not a celebrated record). */
  previousValue: number | null;
}

/** Which records an exercise type tracks. Timed and cardio exercises have none. */
export function trackedRecordTypes(type: ExerciseType): PersonalRecordType[] {
  switch (type) {
    case "WEIGHT_REPS":
      return ["MAX_WEIGHT", "E1RM", "MAX_REPS_AT_WEIGHT", "SET_VOLUME"];
    case "BODYWEIGHT_REPS":
      // Body weight is not known per set, so e1RM and volume would be wrong.
      return ["MAX_WEIGHT", "MAX_REPS_AT_WEIGHT"];
    default:
      return [];
  }
}

/** The record values one set could claim. Only completed working sets with at least 1 rep count. */
export function recordCandidates(type: ExerciseType, set: PrSet): PrCandidate[] {
  if (!set.completed || set.setType !== "WORKING" || set.reps == null || set.reps < 1) return [];
  const tracked = trackedRecordTypes(type);
  if (tracked.length === 0) return [];

  const weight = set.weightKg ?? (type === "BODYWEIGHT_REPS" ? 0 : null);
  if (weight == null) return [];
  if (type === "WEIGHT_REPS" && weight <= 0) return [];

  const out: PrCandidate[] = [];
  if (weight > 0) out.push({ type: "MAX_WEIGHT", value: round2(weight), weightKg: null });
  if (tracked.includes("E1RM")) {
    const e1rm = estimateOneRepMax(weight, set.reps);
    if (e1rm != null) out.push({ type: "E1RM", value: e1rm, weightKg: null });
  }
  out.push({ type: "MAX_REPS_AT_WEIGHT", value: set.reps, weightKg: round2(weight) });
  if (tracked.includes("SET_VOLUME")) {
    out.push({ type: "SET_VOLUME", value: round2(weight * set.reps), weightKg: null });
  }
  return out;
}

/** Best values so far for one exercise. */
export interface Bests {
  MAX_WEIGHT: number | null;
  E1RM: number | null;
  SET_VOLUME: number | null;
  /** weight → most reps at exactly that weight */
  repsAtWeight: Map<number, number>;
}

export function emptyBests(): Bests {
  return { MAX_WEIGHT: null, E1RM: null, SET_VOLUME: null, repsAtWeight: new Map() };
}

/**
 * The best to beat for a record candidate. For reps at a weight, any set at the
 * same or a heavier weight counts: 8 reps at 90 kg is no record if you have
 * already done 8 at 100 kg.
 */
export function previousBest(bests: Bests, candidate: PrCandidate): number | null {
  if (candidate.type !== "MAX_REPS_AT_WEIGHT") return bests[candidate.type];
  let best: number | null = null;
  for (const [weight, reps] of bests.repsAtWeight) {
    if (weight >= (candidate.weightKg ?? 0) - EPSILON && (best == null || reps > best)) best = reps;
  }
  return best;
}

export function addToBests(bests: Bests, candidate: PrCandidate): void {
  if (candidate.type === "MAX_REPS_AT_WEIGHT") {
    const weight = candidate.weightKg ?? 0;
    const current = bests.repsAtWeight.get(weight);
    if (current == null || candidate.value > current)
      bests.repsAtWeight.set(weight, candidate.value);
    return;
  }
  const current = bests[candidate.type];
  if (current == null || candidate.value > current) bests[candidate.type] = candidate.value;
}

/** Bests from stored PersonalRecord rows (each row is a best at the time it was set). */
export function bestsFromRecords(records: PrCandidate[]): Bests {
  const bests = emptyBests();
  for (const record of records) addToBests(bests, record);
  return bests;
}

/**
 * Live check for one set just logged: the records it beats. First-time values
 * are not reported (there is nothing to beat yet).
 */
export function detectPersonalRecords(type: ExerciseType, set: PrSet, bests: Bests): PrRecord[] {
  const records: PrRecord[] = [];
  for (const candidate of recordCandidates(type, set)) {
    const previous = previousBest(bests, candidate);
    if (previous != null && candidate.value > previous) {
      records.push({ ...candidate, setLogId: set.setLogId, previousValue: previous });
    }
  }
  return records;
}

/**
 * The full record history of one exercise, oldest session first. In each
 * session, the best set per record type is stored when it beats every earlier
 * session (ties are not records). The first value is stored as a baseline with
 * previousValue null. Run again from scratch whenever history changes.
 */
export function buildPersonalRecordHistory(
  type: ExerciseType,
  sessions: { sets: PrSet[] }[],
): Array<PrRecord & { sessionIndex: number }> {
  const bests = emptyBests();
  const records: Array<PrRecord & { sessionIndex: number }> = [];

  sessions.forEach((session, sessionIndex) => {
    const candidates = session.sets.flatMap((set) =>
      recordCandidates(type, set).map((candidate) => ({ candidate, setLogId: set.setLogId })),
    );

    // The best candidate of this session per record (and per weight for reps).
    // Sets are in order, so on a tie the earlier set keeps the record.
    const sessionBest = new Map<string, { candidate: PrCandidate; setLogId: string }>();
    for (const entry of candidates) {
      const key =
        entry.candidate.type === "MAX_REPS_AT_WEIGHT"
          ? `${entry.candidate.type}:${entry.candidate.weightKg}`
          : entry.candidate.type;
      const current = sessionBest.get(key);
      if (!current || entry.candidate.value > current.candidate.value) sessionBest.set(key, entry);
    }

    for (const { candidate, setLogId } of sessionBest.values()) {
      if (candidate.type === "MAX_REPS_AT_WEIGHT") {
        // Beaten in this same session by as many reps at a heavier weight.
        const dominated = candidates.some(
          (other) =>
            other.candidate.type === "MAX_REPS_AT_WEIGHT" &&
            (other.candidate.weightKg ?? 0) > (candidate.weightKg ?? 0) &&
            other.candidate.value >= candidate.value,
        );
        if (dominated) continue;
      }
      const previous = previousBest(bests, candidate);
      if (previous == null || candidate.value > previous) {
        records.push({ ...candidate, setLogId, previousValue: previous, sessionIndex });
      }
    }

    for (const { candidate } of candidates) addToBests(bests, candidate);
  });

  return records;
}
