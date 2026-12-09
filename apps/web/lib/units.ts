/**
 * Weights are stored in kg. Pounds exist only on screen: convert at the edges.
 */
export type WeightUnit = "KG" | "LB";

export const KG_PER_LB = 0.45359237;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** kg -> the user's unit, rounded to 2 decimals for display and inputs. */
export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === "KG" ? round2(kg) : round2(kg / KG_PER_LB);
}

/** The user's unit -> kg, rounded to 2 decimals (what the API accepts). */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === "KG" ? round2(value) : round2(value * KG_PER_LB);
}

export const unitLabel = (unit: WeightUnit) => (unit === "KG" ? "kg" : "lb");

export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${fromKg(kg, unit)} ${unitLabel(unit)}`;
}

/**
 * For the workout screen: kg to 2 decimals, lb to 1 (105.0 lb, not 105.01).
 * Round-tripping a shown lb value through toKg gives the same value back.
 */
export function displayWeight(kg: number, unit: WeightUnit): number {
  return unit === "KG" ? round2(kg) : Math.round((kg / KG_PER_LB) * 10) / 10;
}

const LB_STEPS = [1, 2.5, 5, 10, 25];

/** The +/- step in the user's unit: the kg increment, or the nearest plate-friendly lb step. */
export function weightStep(incrementKg: number, unit: WeightUnit): number {
  if (unit === "KG") return incrementKg;
  const lb = incrementKg / KG_PER_LB;
  return LB_STEPS.reduce((best, s) => (Math.abs(s - lb) < Math.abs(best - lb) ? s : best));
}
