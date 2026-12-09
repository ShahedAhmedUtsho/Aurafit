import { z } from "zod";

/** Express "trust proxy": a hop count ("1"), "true"/"false", or names/IPs like "loopback". */
function parseTrustProxy(value: string): boolean | number | string {
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

const envSchema = z
  .object({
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
    // Signs session cookies and tokens. Generate with: openssl rand -base64 32
    BETTER_AUTH_SECRET: z
      .string({ error: "is required (generate one with: openssl rand -base64 32)" })
      .min(32, "must be at least 32 characters (generate one with: openssl rand -base64 32)"),
    // Which proxies may set X-Forwarded-For (for real client IPs in rate limits and logs).
    // "loopback" trusts the local Next.js dev server; use the hop count (e.g. "1") behind a host's proxy.
    TRUST_PROXY: z.string().default("loopback").transform(parseTrustProxy),
    // Email: printed to the console in development, sent with Resend in production.
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(3).default("AuraFit <no-reply@aurafit.local>"),
    // "console" prints emails (with their links) to the log instead of sending them.
    // Only for running a production build on your own machine (docker-compose.prod.yml);
    // never on a real server. Default: "resend" when RESEND_API_KEY is set, else "console"
    // outside production.
    EMAIL_TRANSPORT: z.enum(["resend", "console"]).optional(),
  })
  .superRefine((env, ctx) => {
    const transport = env.EMAIL_TRANSPORT ?? (env.RESEND_API_KEY ? "resend" : undefined);
    if (transport === "resend" && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: 'is required when EMAIL_TRANSPORT is "resend"',
      });
    }
    if (env.NODE_ENV === "production" && !transport) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "is required in production (emails cannot be sent without it)",
      });
    }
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
