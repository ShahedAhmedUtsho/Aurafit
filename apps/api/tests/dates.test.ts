import { describe, expect, it } from "vitest";
import { trendPoints } from "../src/services/bodyWeight.service.js";
import { csvCell } from "../src/services/export.service.js";
import {
  addDays,
  addMonths,
  endOfMonth,
  resolveRange,
  startOfWeek,
  todayIn,
  weekStreaks,
} from "../src/utils/dates.js";

describe("local dates", () => {
  it("today depends on the timezone", () => {
    const instant = new Date("2026-11-30T19:00:00Z");
    expect(todayIn("UTC", instant)).toBe("2026-11-30");
    expect(todayIn("Asia/Dhaka", instant)).toBe("2026-12-01"); // UTC+6
    expect(todayIn("America/New_York", instant)).toBe("2026-11-30");
  });

  it("weeks start on Monday", () => {
    expect(startOfWeek("2026-12-09")).toBe("2026-12-07"); // Wednesday
    expect(startOfWeek("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(startOfWeek("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(startOfWeek("2027-01-01")).toBe("2026-12-28"); // across a year
  });

  it("month arithmetic", () => {
    expect(endOfMonth("2026-02-10")).toBe("2026-02-28");
    expect(endOfMonth("2028-02-01")).toBe("2028-02-29");
    expect(addMonths("2026-01-01", -2)).toBe("2025-11-01");
    expect(addDays("2026-03-28", 3)).toBe("2026-03-31"); // no DST drift
  });

  it("resolves stats ranges as calendar periods", () => {
    const today = "2026-12-09";
    expect(resolveRange("week", today)).toEqual({ from: "2026-12-07", to: "2026-12-13" });
    expect(resolveRange("month", today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(resolveRange("3m", today)).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(resolveRange("year", today)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(resolveRange("custom", today, { from: "2026-01-05", to: "2026-02-01" })).toEqual({
      from: "2026-01-05",
      to: "2026-02-01",
    });
  });
});

describe("week streaks", () => {
  const thisWeek = "2026-12-07";

  it("counts consecutive weeks up to this week", () => {
    expect(weekStreaks(["2026-12-07", "2026-11-30", "2026-11-23"], thisWeek)).toEqual({
      current: 3,
      longest: 3,
    });
  });

  it("is still alive when this week has no workout yet", () => {
    expect(weekStreaks(["2026-11-30", "2026-11-23"], thisWeek)).toEqual({ current: 2, longest: 2 });
  });

  it("is broken by a missed week", () => {
    expect(weekStreaks(["2026-11-23", "2026-11-16"], thisWeek)).toEqual({ current: 0, longest: 2 });
  });

  it("remembers the longest run", () => {
    const weeks = [
      "2026-10-05",
      "2026-10-12",
      "2026-10-19",
      "2026-10-26",
      "2026-11-30",
      "2026-12-07",
    ];
    expect(weekStreaks(weeks, thisWeek)).toEqual({ current: 2, longest: 4 });
  });

  it("handles no workouts and duplicates", () => {
    expect(weekStreaks([], thisWeek)).toEqual({ current: 0, longest: 0 });
    expect(weekStreaks(["2026-12-07", "2026-12-07"], thisWeek)).toEqual({ current: 1, longest: 1 });
  });

  it("runs across a new year", () => {
    expect(weekStreaks(["2026-12-21", "2026-12-28", "2027-01-04"], "2027-01-04")).toEqual({
      current: 3,
      longest: 3,
    });
  });
});

describe("body weight trend", () => {
  it("is the average of the entries in the last 7 days", () => {
    const entries = [
      { id: "a", date: "2026-11-01", weightKg: 80 },
      { id: "b", date: "2026-11-03", weightKg: 81 },
      { id: "c", date: "2026-11-08", weightKg: 79 },
      { id: "d", date: "2026-11-10", weightKg: 78 },
    ];
    expect(trendPoints(entries, "2026-11-03")).toEqual([
      { date: "2026-11-03", weightKg: 81, trendKg: 80.5 }, // Nov 1 and 3
      { date: "2026-11-08", weightKg: 79, trendKg: 80 }, // Nov 3 and 8 (Nov 1 is 7 days back)
      { date: "2026-11-10", weightKg: 78, trendKg: 78.5 }, // Nov 8 and 10
    ]);
  });
});

describe("CSV cells", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell("Push, heavy")).toBe('"Push, heavy"');
    expect(csvCell('The "big" day')).toBe('"The ""big"" day"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(62.5)).toBe("62.5");
  });

  it("keeps spreadsheet formulas as text", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("-5 kg")).toBe("'-5 kg");
  });
});
