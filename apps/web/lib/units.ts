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
