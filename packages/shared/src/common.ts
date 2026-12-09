import { z } from "zod";

/** Route params with a database id (cuid). */
export const idParamSchema = z.object({
  id: z.string().min(1).max(64),
});
export type IdParam = z.infer<typeof idParamSchema>;

/** "true" / "false" in a query string. */
export const booleanQuery = z
  .enum(["true", "false"], { error: 'must be "true" or "false"' })
  .transform((v) => v === "true");

/** At most 2 decimal places (the database stores kg as Decimal(…, 2)). */
export const hasAtMostTwoDecimals = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-9;
