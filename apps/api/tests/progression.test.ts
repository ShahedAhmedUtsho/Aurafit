import { describe, expect, it } from "vitest";
import {
  buildPersonalRecordHistory,
  bestsFromRecords,
  deloadWeight,
  detectPersonalRecords,
  emptyBests,
  estimateOneRepMax,
  recordCandidates,
  roundToIncrement,
  suggestNext,
  trackedRecordTypes,
  type EngineSession,
  type EngineSet,
  type EngineTargets,
  type PrSet,
} from "../src/services/progression.service.js";

const targets: EngineTargets = { sets: 3, repMin: 8, repMax: 12, incrementKg: 2.5 };

function working(weightKg: number | null, reps: number, extra: Partial<EngineSet> = {}): EngineSet {
  return {
    setType: "WORKING",
    weightKg,
    reps,
    durationSeconds: null,
    rpe: null,
    completed: true,
    ...extra,
  };
}

/** A session of working sets at one weight: session(60, [12, 12, 12]). */
function session(
  weightKg: number | null,
  reps: number[],
  extra: Partial<EngineSet> = {},
): EngineSession {
  return { sets: reps.map((r) => working(weightKg, r, extra)) };
}

const lift = (history: EngineSession[], t: EngineTargets = targets) =>
  suggestNext({ type: "WEIGHT_REPS", targets: t, history });
const bodyweight = (history: EngineSession[], t: EngineTargets = targets) =>
  suggestNext({ type: "BODYWEIGHT_REPS", targets: t, history });

describe("number helpers", () => {
  it("rounds to the nearest increment, exact halves down", () => {
    expect(roundToIncrement(90, 2.5)).toBe(90);
    expect(roundToIncrement(91.3, 2.5)).toBe(92.5);
    expect(roundToIncrement(91.2, 2.5)).toBe(90);
    expect(roundToIncrement(91.25, 2.5)).toBe(90); // exact half → down
    expect(roundToIncrement(54.9, 2.5)).toBe(55);
    expect(roundToIncrement(18, 2)).toBe(18);
    expect(roundToIncrement(19, 2)).toBe(18); // half → down
    expect(roundToIncrement(41.4, 1.25)).toBe(41.25);
  });

  it("deloads 10% rounded to the increment", () => {
    expect(deloadWeight(100, 2.5)).toBe(90);
    expect(deloadWeight(60, 2.5)).toBe(55); // 54 → 55
    expect(deloadWeight(20, 2.5)).toBe(17.5); // 18 → 17.5
    expect(deloadWeight(32, 2)).toBe(28); // 28.8 → 28
  });

  it("deload always drops at least one increment and never goes below 0", () => {
    expect(deloadWeight(10, 2.5)).toBe(7.5); // 9 would round back up to 10
    expect(deloadWeight(5, 5)).toBe(0);
    expect(deloadWeight(2, 2.5)).toBe(0);
    expect(deloadWeight(0, 2.5)).toBe(0);
  });
});

describe("estimateOneRepMax (Epley)", () => {
  it("uses w × (1 + r/30)", () => {
    expect(estimateOneRepMax(100, 5)).toBe(116.67);
    expect(estimateOneRepMax(100, 10)).toBe(133.33);
    expect(estimateOneRepMax(60, 12)).toBe(84);
  });

  it("returns a single as lifted", () => {
    expect(estimateOneRepMax(140, 1)).toBe(140);
  });

  it("returns null outside 1–12 reps or without a weight", () => {
    expect(estimateOneRepMax(100, 13)).toBeNull();
    expect(estimateOneRepMax(100, 0)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(null, 5)).toBeNull();
    expect(estimateOneRepMax(100, null)).toBeNull();
  });
});

describe("weight and reps: the six rules", () => {
  it("rule 1: no history → bottom of the range, no weight", () => {
    const s = lift([]);
    expect(s.kind).toBe("FIRST_TIME");
    expect(s.suggestedWeightKg).toBeNull();
    expect(s.suggestedReps).toEqual([8, 8, 8]);
    expect(s.reason).toMatch(/No history/);
  });

  it("rule 2: every set at the top at the same weight → + increment, reps to the bottom", () => {
    const s = lift([session(60, [12, 12, 12])]);
    expect(s.kind).toBe("INCREASE_WEIGHT");
    expect(s.label).toBe("Increase weight.");
    expect(s.suggestedWeightKg).toBe(62.5);
    expect(s.suggestedReps).toEqual([8, 8, 8]);
    expect(s.note).toBeNull();
    expect(s.reason).toBe("All 3 sets reached 12 reps at 60 kg.");
  });

  it("rule 2 counts reps above the top as reaching it", () => {
    expect(lift([session(60, [14, 13, 12])]).kind).toBe("INCREASE_WEIGHT");
  });

  it("rule 2 uses the exercise's own increment", () => {
    const s = lift([session(20, [12, 12, 12])], { ...targets, incrementKg: 1.25 });
    expect(s.suggestedWeightKg).toBe(21.25);
  });

  it("rule 3: all at least at the bottom, not all at the top → +1 rep on sets below the top", () => {
    const s = lift([session(60, [12, 10, 8])]);
    expect(s.kind).toBe("ADD_REP");
    expect(s.label).toBe("Add a rep.");
    expect(s.suggestedWeightKg).toBe(60);
    expect(s.suggestedReps).toEqual([12, 11, 9]);
  });

  it("rule 3 never suggests more than the top of the range", () => {
    const s = lift([session(60, [11, 11, 11])]);
    expect(s.suggestedReps).toEqual([12, 12, 12]);
  });

  it("rule 4: any set below the bottom → keep the weight", () => {
    const s = lift([session(60, [10, 8, 6])]);
    expect(s.kind).toBe("REPEAT");
    expect(s.label).toBe("Repeat.");
    expect(s.suggestedWeightKg).toBe(60);
    // The failed set aims for the bottom; the others repeat.
    expect(s.suggestedReps).toEqual([10, 8, 8]);
    expect(s.reason).toBe("1 of 3 sets fell below 8 reps at 60 kg.");
  });

  it("rule 4 even when other sets hit the top", () => {
    expect(lift([session(60, [12, 12, 7])]).kind).toBe("REPEAT");
  });

  it("rule 5: rule 4 in each of the last 2 sessions → deload 10% rounded to the increment", () => {
    const s = lift([session(100, [8, 7, 6]), session(100, [9, 8, 7])]);
    expect(s.kind).toBe("DELOAD");
    expect(s.label).toBe("Deload 10%.");
    expect(s.suggestedWeightKg).toBe(90);
    expect(s.suggestedReps).toEqual([8, 8, 8]);
    expect(s.reason).toContain("100 kg → 90 kg");
  });

  it("rule 5 needs the failure in BOTH sessions", () => {
    // The older failed, the latest did not.
    expect(lift([session(100, [8, 8, 8]), session(100, [8, 7, 6])]).kind).toBe("ADD_REP");
    // The latest failed, the older did not.
    expect(lift([session(100, [8, 7, 6]), session(100, [8, 8, 8])]).kind).toBe("REPEAT");
  });

  it("rule 5 only looks at the last 2 sessions", () => {
    const s = lift([session(100, [8, 7, 6]), session(100, [8, 8, 8]), session(100, [6, 6, 6])]);
    expect(s.kind).toBe("REPEAT");
  });

  it("rule 5 deloads from the heaviest working weight of the last session", () => {
    const s = lift([
      { sets: [working(105, 7), working(100, 8), working(100, 8)] },
      session(100, [7, 7, 7]),
    ]);
    expect(s.suggestedWeightKg).toBe(95); // 94.5 → 95
  });

  it("rule 6: RPE 10 on the last set still increases, with a note", () => {
    const s = lift([
      {
        sets: [
          working(60, 12, { rpe: 8 }),
          working(60, 12, { rpe: 9 }),
          working(60, 12, { rpe: 10 }),
        ],
      },
    ]);
    expect(s.kind).toBe("INCREASE_WEIGHT");
    expect(s.suggestedWeightKg).toBe(62.5);
    expect(s.note).toBe("Last set was max effort.");
  });

  it("rule 6 only looks at the last set", () => {
    const s = lift([
      { sets: [working(60, 12, { rpe: 10 }), working(60, 12), working(60, 12, { rpe: 9 })] },
    ]);
    expect(s.note).toBeNull();
  });

  it("RPE 10 does not change rules 3 or 4", () => {
    const s = lift([{ sets: [working(60, 12), working(60, 10), working(60, 9, { rpe: 10 })] }]);
    expect(s.kind).toBe("ADD_REP");
    expect(s.note).toBeNull();
  });
});

describe("weight and reps: which sets count", () => {
  it("ignores warm-up and drop sets", () => {
    const s = lift([
      {
        sets: [
          working(20, 10, { setType: "WARMUP" }),
          working(40, 5, { setType: "WARMUP" }),
          ...session(60, [12, 12, 12]).sets,
          working(40, 6, { setType: "DROP" }), // below the bottom, but a drop set
        ],
      },
    ]);
    expect(s.kind).toBe("INCREASE_WEIGHT");
    expect(s.suggestedWeightKg).toBe(62.5);
  });

  it("ignores sets that were not completed", () => {
    const s = lift([
      { sets: [...session(60, [12, 12, 12]).sets, working(60, 3, { completed: false })] },
    ]);
    expect(s.kind).toBe("INCREASE_WEIGHT");
  });

  it("skips a session with only warm-ups and uses the one before", () => {
    const s = lift([session(20, [10], { setType: "WARMUP" }), session(60, [12, 10, 9])]);
    expect(s.kind).toBe("ADD_REP");
    expect(s.suggestedWeightKg).toBe(60);
  });

  it("treats a history of only warm-ups as no history", () => {
    expect(lift([session(20, [10, 10], { setType: "WARMUP" })]).kind).toBe("FIRST_TIME");
  });

  it("does not increase when fewer sets than the target were done", () => {
    const s = lift([session(60, [12, 12])]);
    expect(s.kind).toBe("REPEAT");
    expect(s.suggestedWeightKg).toBe(60);
    expect(s.suggestedReps).toEqual([12, 12, 12]);
    expect(s.note).toMatch(/Complete all 3 sets/);
  });

  it("a skipped set is not a failed set", () => {
    const s = lift([session(60, [10, 9])]);
    expect(s.kind).toBe("ADD_REP");
    expect(s.suggestedReps).toEqual([11, 10, 8]); // the missing set starts at the bottom
  });

  it("does not increase when the sets were at different weights", () => {
    const s = lift([{ sets: [working(60, 12), working(60, 12), working(57.5, 12)] }]);
    expect(s.kind).toBe("REPEAT");
    expect(s.suggestedWeightKg).toBe(60);
    expect(s.note).toMatch(/every set at 60 kg/);
  });

  it("extra sets beyond the target still count toward the rules", () => {
    expect(lift([session(60, [12, 12, 12, 7])]).kind).toBe("REPEAT");
    expect(lift([session(60, [12, 12, 12, 12])]).kind).toBe("INCREASE_WEIGHT");
  });

  it("returns one suggested rep count per target set", () => {
    const s = lift([session(60, [10, 10, 10, 10, 10])], { ...targets, sets: 2 });
    expect(s.suggestedReps).toEqual([11, 11]);
  });

  it("works with a single-rep range (e.g. 5–5)", () => {
    const fiveByFive = { sets: 5, repMin: 5, repMax: 5, incrementKg: 2.5 };
    expect(lift([session(100, [5, 5, 5, 5, 5])], fiveByFive).suggestedWeightKg).toBe(102.5);
    expect(lift([session(100, [5, 5, 5, 5, 4])], fiveByFive).kind).toBe("REPEAT");
  });

  it("a full 6-session cycle behaves like double progression", () => {
    const history: EngineSession[] = [];
    const log = (w: number, reps: number[]) => history.unshift(session(w, reps));

    log(60, [8, 8, 8]);
    expect(lift(history).suggestedReps).toEqual([9, 9, 9]);
    log(60, [10, 9, 9]);
    expect(lift(history).suggestedReps).toEqual([11, 10, 10]);
    log(60, [12, 12, 12]);
    expect(lift(history).suggestedWeightKg).toBe(62.5);
    log(62.5, [8, 7, 6]);
    expect(lift(history).kind).toBe("REPEAT");
    log(62.5, [8, 7, 7]);
    expect(lift(history)).toMatchObject({ kind: "DELOAD", suggestedWeightKg: 55 }); // 56.25 → 55 (half down)
  });
});

describe("bodyweight exercises", () => {
  it("first time: bottom of the range, no weight", () => {
    const s = bodyweight([]);
    expect(s.kind).toBe("FIRST_TIME");
    expect(s.suggestedWeightKg).toBeNull();
    expect(s.suggestedReps).toEqual([8, 8, 8]);
    expect(s.note).toMatch(/easier variation/);
  });

  it("progresses reps first", () => {
    const s = bodyweight([session(null, [10, 9, 8])]);
    expect(s.kind).toBe("ADD_REP");
    expect(s.suggestedWeightKg).toBeNull();
    expect(s.suggestedReps).toEqual([11, 10, 9]);
    expect(s.reason).toContain("bodyweight");
  });

  it("at the top on all sets → add weight (belt or vest) or a harder variation", () => {
    const s = bodyweight([session(null, [12, 12, 12])]);
    expect(s.kind).toBe("ADD_LOAD_OR_VARIATION");
    expect(s.suggestedWeightKg).toBe(2.5);
    expect(s.suggestedReps).toEqual([8, 8, 8]);
    expect(s.note).toMatch(/belt or weight vest/);
    expect(s.note).toMatch(/harder variation/);
  });

  it("treats 0 kg added the same as none", () => {
    expect(bodyweight([session(0, [12, 12, 12])]).kind).toBe("ADD_LOAD_OR_VARIATION");
  });

  it("with added weight, uses normal double progression", () => {
    const s = bodyweight([session(10, [12, 12, 12])]);
    expect(s.kind).toBe("INCREASE_WEIGHT");
    expect(s.suggestedWeightKg).toBe(12.5);
    expect(bodyweight([session(10, [10, 9, 8])]).suggestedWeightKg).toBe(10);
  });

  it("repeats when a set falls below the bottom", () => {
    const s = bodyweight([session(null, [9, 7, 6])]);
    expect(s.kind).toBe("REPEAT");
    expect(s.suggestedReps).toEqual([9, 8, 8]);
  });

  it("two failed sessions with no added weight → easier variation, not a deload", () => {
    const s = bodyweight([session(null, [7, 6, 5]), session(null, [7, 7, 6])]);
    expect(s.kind).toBe("REPEAT");
    expect(s.suggestedWeightKg).toBeNull();
    expect(s.note).toMatch(/easier variation/);
  });

  it("two failed sessions with added weight → deload the added weight", () => {
    const s = bodyweight([session(20, [7, 6, 5]), session(20, [7, 7, 6])]);
    expect(s.kind).toBe("DELOAD");
    expect(s.suggestedWeightKg).toBe(17.5);
  });

  it("a deload that removes all added weight suggests none", () => {
    const s = bodyweight([session(2.5, [7, 6, 5]), session(2.5, [7, 7, 6])]);
    expect(s.kind).toBe("DELOAD");
    expect(s.suggestedWeightKg).toBeNull();
  });
});

describe("timed exercises", () => {
  const plank = { sets: 3, repMin: 30, repMax: 60, incrementKg: 2.5 };
  const held = (durations: number[], target?: number): EngineSession => ({
    targetDurationSeconds: target ?? null,
    sets: durations.map((d) => ({ ...working(null, 0), reps: null, durationSeconds: d })),
  });
  const timed = (history: EngineSession[]) =>
    suggestNext({ type: "DURATION", targets: plank, history });

  it("first time: the starting target for every set", () => {
    const s = timed([]);
    expect(s.kind).toBe("FIRST_TIME");
    expect(s.suggestedDurationSeconds).toEqual([30, 30, 30]);
    expect(s.suggestedReps).toEqual([]);
  });

  it("+5 s per set once every set reaches the target", () => {
    const s = timed([held([45, 47, 45], 45)]);
    expect(s.kind).toBe("INCREASE_TIME");
    expect(s.suggestedDurationSeconds).toEqual([50, 50, 50]);
  });

  it("repeats the target when a set falls short", () => {
    const s = timed([held([45, 45, 40], 45)]);
    expect(s.kind).toBe("REPEAT");
    expect(s.suggestedDurationSeconds).toEqual([45, 45, 45]);
    expect(s.reason).toBe("2 of 3 sets reached 45 s.");
  });

  it("does not increase when fewer sets than the target were done", () => {
    expect(timed([held([45, 45], 45)]).kind).toBe("REPEAT");
  });

  it("falls back to the starting target when the old target is unknown", () => {
    expect(timed([held([30, 31, 30])]).suggestedDurationSeconds).toEqual([35, 35, 35]);
  });

  it("ignores warm-up holds", () => {
    const s = timed([
      {
        targetDurationSeconds: 45,
        sets: [
          { ...working(null, 0), reps: null, durationSeconds: 10, setType: "WARMUP" },
          ...held([45, 45, 45]).sets,
        ],
      },
    ]);
    expect(s.kind).toBe("INCREASE_TIME");
  });
});

describe("cardio", () => {
  it("never suggests; shows last time only", () => {
    const s = suggestNext({
      type: "DISTANCE_TIME",
      targets,
      history: [{ sets: [{ ...working(null, 0), reps: null, durationSeconds: 1200 }] }],
    });
    expect(s.kind).toBe("LAST_TIME_ONLY");
    expect(s.suggestedWeightKg).toBeNull();
    expect(s.suggestedReps).toEqual([]);
    expect(s.suggestedDurationSeconds).toEqual([]);
  });
});

// ─── Personal records ────────────────────────────────────────────────────────

let setCounter = 0;
function prSet(weightKg: number | null, reps: number, extra: Partial<PrSet> = {}): PrSet {
  setCounter += 1;
  return {
    setLogId: `s${setCounter}`,
    setType: "WORKING",
    weightKg,
    reps,
    completed: true,
    ...extra,
  };
}

describe("record candidates", () => {
  it("weight and reps: all four records", () => {
    expect(recordCandidates("WEIGHT_REPS", prSet(100, 5))).toEqual([
      { type: "MAX_WEIGHT", value: 100, weightKg: null },
      { type: "E1RM", value: 116.67, weightKg: null },
      { type: "MAX_REPS_AT_WEIGHT", value: 5, weightKg: 100 },
      { type: "SET_VOLUME", value: 500, weightKg: null },
    ]);
  });

  it("no e1RM above 12 reps", () => {
    const types = recordCandidates("WEIGHT_REPS", prSet(40, 15)).map((c) => c.type);
    expect(types).toEqual(["MAX_WEIGHT", "MAX_REPS_AT_WEIGHT", "SET_VOLUME"]);
  });

  it("only completed working sets with at least 1 rep", () => {
    expect(recordCandidates("WEIGHT_REPS", prSet(100, 5, { setType: "WARMUP" }))).toEqual([]);
    expect(recordCandidates("WEIGHT_REPS", prSet(100, 5, { setType: "DROP" }))).toEqual([]);
    expect(recordCandidates("WEIGHT_REPS", prSet(100, 5, { completed: false }))).toEqual([]);
    expect(recordCandidates("WEIGHT_REPS", prSet(100, 0))).toEqual([]);
    expect(recordCandidates("WEIGHT_REPS", prSet(null, 5))).toEqual([]);
    expect(recordCandidates("WEIGHT_REPS", prSet(0, 5))).toEqual([]);
  });

  it("bodyweight: reps at added weight, and max added weight", () => {
    expect(trackedRecordTypes("BODYWEIGHT_REPS")).toEqual(["MAX_WEIGHT", "MAX_REPS_AT_WEIGHT"]);
    expect(recordCandidates("BODYWEIGHT_REPS", prSet(null, 15))).toEqual([
      { type: "MAX_REPS_AT_WEIGHT", value: 15, weightKg: 0 },
    ]);
    expect(recordCandidates("BODYWEIGHT_REPS", prSet(10, 8))).toEqual([
      { type: "MAX_WEIGHT", value: 10, weightKg: null },
      { type: "MAX_REPS_AT_WEIGHT", value: 8, weightKg: 10 },
    ]);
  });

  it("timed and cardio track no records", () => {
    expect(trackedRecordTypes("DURATION")).toEqual([]);
    expect(trackedRecordTypes("DISTANCE_TIME")).toEqual([]);
    expect(recordCandidates("DURATION", prSet(null, 1))).toEqual([]);
  });
});

describe("live record detection", () => {
  const bests = bestsFromRecords([
    { type: "MAX_WEIGHT", value: 100, weightKg: null },
    { type: "E1RM", value: 120, weightKg: null },
    { type: "SET_VOLUME", value: 800, weightKg: null },
    { type: "MAX_REPS_AT_WEIGHT", value: 5, weightKg: 100 },
    { type: "MAX_REPS_AT_WEIGHT", value: 8, weightKg: 80 },
  ]);
  const detect = (set: PrSet) =>
    detectPersonalRecords("WEIGHT_REPS", set, bests).map((r) => [r.type, r.value, r.previousValue]);

  it("reports each record a set beats, with the previous best", () => {
    // e1RM 119.58 < 120, volume 512.5 < 800, and 102.5 kg is a new weight (nothing to beat).
    expect(detect(prSet(102.5, 5))).toEqual([["MAX_WEIGHT", 102.5, 100]]);
  });

  it("a heavier single beats max weight and e1RM", () => {
    expect(detect(prSet(125, 1))).toEqual([
      ["MAX_WEIGHT", 125, 100],
      ["E1RM", 125, 120],
    ]);
  });

  it("more reps at a known weight is a record", () => {
    expect(detect(prSet(80, 9))).toEqual([["MAX_REPS_AT_WEIGHT", 9, 8]]);
  });

  it("reps at a lighter weight must beat every heavier weight too", () => {
    expect(detect(prSet(90, 5))).toEqual([]); // 5 at 100 already done
    expect(detect(prSet(90, 6))).toEqual([["MAX_REPS_AT_WEIGHT", 6, 5]]);
  });

  it("ties are not records", () => {
    expect(detect(prSet(100, 5))).toEqual([]);
    expect(detect(prSet(80, 8))).toEqual([]);
  });

  it("first time at a new heaviest weight is not a reps record (nothing to beat)", () => {
    const types = detectPersonalRecords("WEIGHT_REPS", prSet(110, 3), bests).map((r) => r.type);
    expect(types).toContain("MAX_WEIGHT");
    expect(types).not.toContain("MAX_REPS_AT_WEIGHT");
  });

  it("reports nothing for the very first set of an exercise", () => {
    expect(detectPersonalRecords("WEIGHT_REPS", prSet(100, 5), emptyBests())).toEqual([]);
  });

  it("reports nothing for warm-ups", () => {
    expect(detect(prSet(200, 5, { setType: "WARMUP" }))).toEqual([]);
  });
});

describe("record history", () => {
  const types = (records: ReturnType<typeof buildPersonalRecordHistory>) =>
    records.map(
      (r) =>
        `${r.sessionIndex}:${r.type}${r.weightKg != null ? `@${r.weightKg}` : ""}=${r.value}<${r.previousValue}`,
    );

  it("the first session sets baselines (previousValue null), one per type", () => {
    const a = prSet(60, 10);
    const b = prSet(60, 8);
    const records = buildPersonalRecordHistory("WEIGHT_REPS", [{ sets: [a, b] }]);
    expect(types(records)).toEqual([
      "0:MAX_WEIGHT=60<null",
      "0:E1RM=80<null",
      "0:MAX_REPS_AT_WEIGHT@60=10<null",
      "0:SET_VOLUME=600<null",
    ]);
    expect(records.every((r) => r.setLogId === a.setLogId)).toBe(true);
  });

  it("stores only records that beat earlier sessions", () => {
    const records = buildPersonalRecordHistory("WEIGHT_REPS", [
      { sets: [prSet(60, 10)] },
      { sets: [prSet(60, 10)] }, // same: nothing new
      { sets: [prSet(62.5, 8)] }, // heavier: max weight; reps at 62.5 is a first (baseline)
    ]);
    expect(types(records).filter((t) => !t.startsWith("0:"))).toEqual([
      "2:MAX_WEIGHT=62.5<60",
      "2:MAX_REPS_AT_WEIGHT@62.5=8<null",
    ]);
  });

  it("keeps the best set of the session, and the earlier one on a tie", () => {
    const first = prSet(100, 5);
    const records = buildPersonalRecordHistory("WEIGHT_REPS", [
      { sets: [prSet(90, 5)] },
      { sets: [first, prSet(100, 5), prSet(95, 8)] },
    ]);
    const session1 = records.filter((r) => r.sessionIndex === 1);
    expect(session1.find((r) => r.type === "MAX_WEIGHT")?.setLogId).toBe(first.setLogId);
    // 95 × 8 = 760 beats 100 × 5 = 500 for volume and e1RM (120.33 vs 116.67)
    expect(session1.find((r) => r.type === "SET_VOLUME")?.value).toBe(760);
    expect(session1.find((r) => r.type === "E1RM")?.value).toBe(120.33);
  });

  it("skips reps at a weight beaten by a heavier set in the same session", () => {
    const records = buildPersonalRecordHistory("WEIGHT_REPS", [
      { sets: [prSet(100, 6), prSet(90, 6)] },
    ]);
    expect(types(records)).not.toContain("0:MAX_REPS_AT_WEIGHT@90=6<null");
  });

  it("ignores warm-ups, drop sets and incomplete sets", () => {
    const records = buildPersonalRecordHistory("WEIGHT_REPS", [
      { sets: [prSet(60, 8)] },
      {
        sets: [
          prSet(200, 1, { setType: "WARMUP" }),
          prSet(200, 1, { setType: "DROP" }),
          prSet(200, 1, { completed: false }),
        ],
      },
    ]);
    expect(records.every((r) => r.sessionIndex === 0)).toBe(true);
  });

  it("timed and cardio exercises have no records", () => {
    expect(buildPersonalRecordHistory("DURATION", [{ sets: [prSet(null, 1)] }])).toEqual([]);
  });

  it("is rebuilt correctly when a session is removed", () => {
    const s1 = { sets: [prSet(60, 10)] };
    const s2 = { sets: [prSet(70, 10)] };
    const s3 = { sets: [prSet(65, 10)] };
    const all = buildPersonalRecordHistory("WEIGHT_REPS", [s1, s2, s3]);
    expect(all.some((r) => r.sessionIndex === 2 && r.type === "MAX_WEIGHT")).toBe(false);
    // Without the 70 kg session, 65 kg becomes a record over 60 kg.
    const without = buildPersonalRecordHistory("WEIGHT_REPS", [s1, s3]);
    expect(without.find((r) => r.sessionIndex === 1 && r.type === "MAX_WEIGHT")).toMatchObject({
      value: 65,
      previousValue: 60,
    });
  });
});
