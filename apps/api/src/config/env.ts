import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string({ error: "is required" })
    .refine((v) => /^postgres(ql)?:\/\//.test(v), "must be a postgresql:// connection URL"),
  // Normalised to a bare origin ("http://localhost:3000/" -> "http://localhost:3000")
  // because CORS compares it exactly with the browser's Origin header.
  FRONTEND_URL: z
    .url({ error: "must be a URL, e.g. http://localhost:3000" })
    .transform((v) => new URL(v).origin),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Parse and validate environment variables. Throws one readable error listing every problem. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(
      `Invalid environment variables:\n${problems}\n` +
        "Copy apps/api/.env.example to apps/api/.env and fill in the values.",
    );
  }
  return result.data;
}

function loadEnvOrExit(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    // Print only the readable list (no stack trace) and stop: the app cannot run misconfigured.
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

export const env = loadEnvOrExit();

export const isProduction = env.NODE_ENV === "production";
