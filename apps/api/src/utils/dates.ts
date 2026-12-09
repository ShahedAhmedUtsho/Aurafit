/**
 * Calendar-date helpers. A "local date" is a YYYY-MM-DD string in the user's
 * timezone. Arithmetic is done on UTC midnights, so daylight saving changes
 * never shift a date.
 */
import type { DateRangeDto, StatsRange } from "@aurafit/shared";

const DAY_MS = 86_400_000;

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Today's date in a timezone, e.g. todayIn("Asia/Dhaka", now). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** Weeks start on Monday (ISO 8601). */
export function startOfWeek(date: string): string {
  const weekday = (new Date(toUtc(date)).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(date, -weekday);
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** First day of the month `months` away (negative = earlier). */
export function addMonths(monthStart: string, months: number): string {
  const d = new Date(toUtc(monthStart));
  d.setUTCMonth(d.getUTCMonth() + months, 1);
  return fromUtc(d.getTime());
}

export function endOfMonth(date: string): string {
  return addDays(addMonths(startOfMonth(date), 1), -1);
}

/** The inclusive local date range of a stats period. */
export function resolveRange(
  range: StatsRange,
  today: string,
  custom: { from?: string; to?: string } = {},
): DateRangeDto {
  switch (range) {
    case "week": {
      const from = startOfWeek(today);
      return { from, to: addDays(from, 6) };
    }
    case "month":
      return { from: startOfMonth(today), to: endOfMonth(today) };
    case "3m":
      return { from: addMonths(startOfMonth(today), -2), to: endOfMonth(today) };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
    case "custom":
      if (!custom.from || !custom.to) throw new Error("A custom range needs from and to");
      return { from: custom.from, to: custom.to };
  }
}

/**
 * Streaks of weeks with at least one workout. `weeks` are week starts
 * (Mondays) that had a workout, in any order. The current streak runs up to
 * this week, or up to last week when this week has no workout yet, so it does
 * not drop to 0 every Monday morning.
 */
export function weekStreaks(weeks: string[], thisWeek: string) {
  const sorted = [...new Set(weeks)].sort();
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const week of sorted) {
    run = previous !== null && daysBetween(previous, week) === 7 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = week;
  }

  const has = new Set(sorted);
  let cursor = has.has(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  let current = 0;
  while (has.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -7);
  }
  return { current, longest };
}

/** The local date of an instant in a timezone. */
export const toLocalDate = (instant: Date, timeZone: string) => todayIn(timeZone, instant);
