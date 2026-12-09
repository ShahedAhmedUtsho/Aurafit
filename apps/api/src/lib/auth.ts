import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USER_ROLES,
  USER_STATUSES,
} from "@aurafit/shared";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { env, isProduction } from "../config/env.js";
import { recordSecurityEvent } from "../services/securityEvent.service.js";
import { emailSender, passwordResetEmail, verificationEmail } from "./email.js";
import { prisma } from "./prisma.js";

export const AUTH_BASE_PATH = "/api/v1/auth";

/**
 * Express overwrites this header with req.ip (which honours TRUST_PROXY) on every
 * request, so a client cannot spoof the IP used for rate limits and the security log.
 */
export const CLIENT_IP_HEADER = "x-client-ip";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function requestMeta(headers: Headers | undefined) {
  return {
    ip: headers?.get(CLIENT_IP_HEADER) ?? null,
    userAgent: headers?.get("user-agent") ?? null,
  };
}

async function logSignIn(
  body: unknown,
  headers: Headers | undefined,
  returned: unknown,
  userId: string | undefined,
) {
  const meta = requestMeta(headers);
  if (isAPIError(returned)) {
    const rawEmail = (body as { email?: unknown } | undefined)?.email;
    const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : null;
    const user = email
      ? await prisma.user.findUnique({ where: { email }, select: { id: true } })
      : null;
    await recordSecurityEvent({ type: "LOGIN_FAILED", userId: user?.id ?? null, ...meta });
    return;
  }
  if (userId) await recordSecurityEvent({ type: "LOGIN", userId, ...meta });
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  !isAPIError(v) &&
  !(v instanceof Response);

/** Copy of a response body without `token` / `session.token`; the same object if there are none. */
function withoutSessionTokens(value: unknown): unknown {
  if (!isPlainObject(value)) return value;
  const session = value.session;
  const hasTopToken = "token" in value;
  const hasSessionToken = isPlainObject(session) && "token" in session;
  if (!hasTopToken && !hasSessionToken) return value;

  const { token: _token, ...rest } = value;
  if (hasSessionToken) {
    const { token: _sessionToken, ...sessionRest } = session;
    return { ...(hasTopToken ? rest : value), session: sessionRest };
  }
  return rest;
}

export const auth = betterAuth({
  appName: "AuraFit",
  // The browser reaches the API through the Next.js /api rewrite, so links in emails
  // and cookies use the web origin (same origin = no cross-site cookie problems).
  baseURL: env.FRONTEND_URL,
  basePath: AUTH_BASE_PATH,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.FRONTEND_URL],
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  telemetry: { enabled: false },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    autoSignIn: false,
    resetPasswordTokenExpiresIn: HOUR,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await emailSender.send(passwordResetEmail(user.email, user.name, url));
    },
    onPasswordReset: async ({ user }, request) => {
      await recordSecurityEvent({
        type: "PASSWORD_CHANGED",
        userId: user.id,
        ...requestMeta(request?.headers),
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: DAY,
    sendVerificationEmail: async ({ user, url }) => {
      await emailSender.send(verificationEmail(user.email, user.name, url));
    },
  },

  user: {
    // Server-owned: `input: false` means sign-up and update-user requests cannot set them.
    additionalFields: {
      role: { type: [...USER_ROLES], required: false, defaultValue: "USER", input: false },
      status: { type: [...USER_STATUSES], required: false, defaultValue: "ACTIVE", input: false },
    },
  },

  session: {
    expiresIn: 30 * DAY,
    updateAge: DAY, // refresh the expiry at most once a day while the user is active
  },

  rateLimit: {
    enabled: true, // also in development, so limits are tested before launch
    storage: "database",
    window: MINUTE,
    max: 100,
    customRules: {
      "/sign-in/email": { window: MINUTE, max: 5 },
      "/sign-up/email": { window: 10 * MINUTE, max: 5 },
      "/request-password-reset": { window: 10 * MINUTE, max: 3 },
      "/reset-password": { window: 10 * MINUTE, max: 5 },
      "/reset-password/*": { window: 10 * MINUTE, max: 5 },
      "/send-verification-email": { window: 10 * MINUTE, max: 3 },
      "/change-password": { window: 10 * MINUTE, max: 5 },
    },
  },

  advanced: {
    cookiePrefix: "aurafit",
    useSecureCookies: isProduction,
    // IDs come from the database default (cuid), like every other table.
    database: { generateId: false },
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
  },

  databaseHooks: {
    user: {
      create: {
        // Every new user gets default settings.
        after: async (user) => {
          await prisma.userSettings.upsert({
            where: { userId: user.id },
            update: {},
            create: { userId: user.id },
          });
        },
      },
    },
    session: {
      create: {
        // Suspended users cannot start a session. Status is read from the database.
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { status: true },
          });
          if (user?.status === "SUSPENDED") {
            throw new APIError("FORBIDDEN", { message: "Your account is suspended" });
          }
        },
      },
    },
    account: {
      update: {
        // "Change password" (reset is recorded in emailAndPassword.onPasswordReset).
        after: async (account, ctx) => {
          if (account.providerId !== "credential" || ctx?.path !== "/change-password") return;
          await recordSecurityEvent({
            type: "PASSWORD_CHANGED",
            userId: account.userId,
            ...requestMeta(ctx.headers),
          });
        },
      },
    },
  },

  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      const returned = ctx.context.returned;
      if (ctx.path === "/sign-in/email")
        await logSignIn(ctx.body, ctx.headers, returned, ctx.context.newSession?.user.id);

      // The session lives in an httpOnly cookie that page JavaScript cannot read. Also
      // returning its token in a JSON body would let an XSS bug steal the session, so
      // strip it from every auth response (sign-in, get-session, ...).
      const stripped = withoutSessionTokens(returned);
      if (stripped !== returned && isPlainObject(stripped)) return ctx.json(stripped);
    }),
  },
});
