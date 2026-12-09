import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/lib/logger.js";
import { prisma } from "../src/lib/prisma.js";
import { getAuthUser, requireAuth, requireRole } from "../src/middleware/auth.js";
import { createGlobalErrorHandler } from "../src/middleware/globalErrorHandler.js";
import { createRequestLogger } from "../src/middleware/requestLogger.js";
import {
  AUTH,
  browser,
  linkPath,
  newCredentials,
  outbox,
  resetDatabase,
  signUpVerifiedUser,
} from "./helpers/auth.js";

const app = createApp();

beforeEach(resetDatabase);

async function eventsFor(userId: string | null) {
  return prisma.securityEvent.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
}

describe("sign up and email verification", () => {
  it("creates an unverified user with default settings and emails a verification link", async () => {
    const creds = newCredentials();
    const res = await browser(app).post(`${AUTH}/sign-up/email`).send(creds);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: creds.email, emailVerified: false, role: "USER" });
    expect(res.headers["set-cookie"]).toBeUndefined(); // no session until verified

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: creds.email },
      include: { settings: true },
    });
    expect(user.settings).toMatchObject({ unit: "KG", defaultRestSeconds: 120 });

    const email = outbox().lastTo(creds.email);
    expect(email?.subject).toBe("Verify your AuraFit email");
    expect(linkPath(email?.text ?? "", "Verify email")).toMatch(
      /^\/api\/v1\/auth\/verify-email\?token=/,
    );
  });

  it("rejects a password shorter than 10 characters", async () => {
    const res = await browser(app)
      .post(`${AUTH}/sign-up/email`)
      .send({ ...newCredentials(), password: "short-pw1" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("PASSWORD_TOO_SHORT");
  });

  it("does not allow logging in before the email is verified", async () => {
    const creds = newCredentials();
    const client = browser(app);
    await client.post(`${AUTH}/sign-up/email`).send(creds).expect(200);

    const res = await client
      .post(`${AUTH}/sign-in/email`)
      .send({ email: creds.email, password: creds.password });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("EMAIL_NOT_VERIFIED");
    expect(res.headers["set-cookie"]).toBeUndefined();
    const user = await prisma.user.findUniqueOrThrow({ where: { email: creds.email } });
    expect((await eventsFor(user.id)).map((e) => e.type)).toEqual(["LOGIN_FAILED"]);
  });

  it("logs in after verifying, with an httpOnly SameSite=Lax session cookie", async () => {
    const creds = newCredentials();
    const ip = "198.51.100.7";
    const client = browser(app, ip);
    await client.post(`${AUTH}/sign-up/email`).send(creds).expect(200);
    await client
      .get(linkPath(outbox().lastTo(creds.email)?.text ?? "", "Verify email"))
      .expect(302);

    const res = await request(app)
      .post(`${AUTH}/sign-in/email`)
      .set("Origin", "http://localhost:3000")
      .set("X-Forwarded-For", ip)
      .set("User-Agent", "AuraFit-Test/1.0")
      .send({ email: creds.email, password: creds.password });

    expect(res.status).toBe(200);
    const cookie = (res.headers["set-cookie"] as unknown as string[]).find((c) =>
      c.startsWith("aurafit.session_token="),
    );
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");

    const user = await prisma.user.findUniqueOrThrow({ where: { email: creds.email } });
    const login = (await eventsFor(user.id)).find((e) => e.type === "LOGIN");
    expect(login).toMatchObject({ ip, userAgent: "AuraFit-Test/1.0" });
  });
});

describe("log in, log out and GET /api/v1/me", () => {
  it("returns 401 without a session cookie, or with a forged one", async () => {
    const noCookie = await request(app).get("/api/v1/me");
    expect(noCookie.status).toBe(401);
    expect(noCookie.body).toEqual({ success: false, message: "You need to log in" });

    const forged = await request(app)
      .get("/api/v1/me")
      .set("Cookie", "aurafit.session_token=not-a-real-token");
    expect(forged.status).toBe(401);
  });

  it("returns the current user and settings for a logged-in user", async () => {
    const { client, creds, user } = await signUpVerifiedUser(app);

    const res = await client.get("/api/v1/me");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        user: {
          id: user.id,
          name: creds.name,
          email: creds.email,
          emailVerified: true,
          image: null,
          role: "USER",
          status: "ACTIVE",
          createdAt: user.createdAt.toISOString(),
        },
        settings: {
          unit: "KG",
          defaultIncrementKg: 2.5,
          defaultRestSeconds: 120,
          theme: "LIGHT",
          timezone: "UTC",
        },
      },
    });
  });

  it("rejects a wrong password with 401 and records LOGIN_FAILED", async () => {
    const { creds, user } = await signUpVerifiedUser(app);

    const res = await browser(app)
      .post(`${AUTH}/sign-in/email`)
      .send({ email: creds.email, password: "wrong-password-123" });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect((await eventsFor(user.id)).at(-1)?.type).toBe("LOGIN_FAILED");
  });

  it("records a failed login for an unknown email without a user id", async () => {
    await browser(app)
      .post(`${AUTH}/sign-in/email`)
      .send({ email: "nobody@example.com", password: "whatever-password" })
      .expect(401);

    expect((await eventsFor(null)).map((e) => e.type)).toEqual(["LOGIN_FAILED"]);
  });

  it("logs out: the session stops working", async () => {
    const { client } = await signUpVerifiedUser(app);
    await client.get("/api/v1/me").expect(200);

    await client.post(`${AUTH}/sign-out`).send({}).expect(200);

    await client.get("/api/v1/me").expect(401);
  });
});

describe("roles and account status", () => {
  /** A protected admin route, built from the real middleware. */
  const adminApp = express();
  adminApp.use(createRequestLogger(createLogger({ level: "silent" })));
  adminApp.get("/admin-only", requireAuth, requireRole("ADMIN"), (req, res) => {
    res.json({ success: true, data: { role: getAuthUser(req).role } });
  });
  adminApp.use(createGlobalErrorHandler({ isProduction: true }));

  it("a normal user gets 403 on an admin route; an admin gets through", async () => {
    const { cookie, user } = await signUpVerifiedUser(app);

    const asUser = await request(adminApp).get("/admin-only").set("Cookie", cookie);
    expect(asUser.status).toBe(403);
    expect(asUser.body).toEqual({
      success: false,
      message: "You do not have permission to do this",
    });

    // The role is read from the database on every request, so a promotion applies at once.
    await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    const asAdmin = await request(adminApp).get("/admin-only").set("Cookie", cookie);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.role).toBe("ADMIN");
  });

  it("a user cannot set their own role or status (sign-up or update-user)", async () => {
    const creds = newCredentials();
    const signUp = await browser(app)
      .post(`${AUTH}/sign-up/email`)
      .send({ ...creds, role: "ADMIN", status: "ACTIVE" });
    // Either rejected or ignored; it must never create an admin.
    expect([200, 400]).toContain(signUp.status);
    const created = await prisma.user.findUnique({ where: { email: creds.email } });
    expect(created?.role ?? "USER").toBe("USER");

    const { client, user } = await signUpVerifiedUser(app);
    await client.post(`${AUTH}/update-user`).send({ role: "ADMIN" });
    await client.post(`${AUTH}/update-user`).send({ name: "Renamed", role: "ADMIN" });

    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.role).toBe("USER");
  });

  it("a suspended user cannot log in, and an existing session stops working", async () => {
    const { client, creds, user } = await signUpVerifiedUser(app);
    await prisma.user.update({ where: { id: user.id }, data: { status: "SUSPENDED" } });

    const me = await client.get("/api/v1/me");
    expect(me.status).toBe(403);
    expect(me.body.message).toBe("Your account is suspended");

    const login = await browser(app)
      .post(`${AUTH}/sign-in/email`)
      .send({ email: creds.email, password: creds.password });
    expect(login.status).toBe(403);
    expect(login.body.message).toBe("Your account is suspended");
  });
});

describe("change, forgot and reset password", () => {
  it("change password requires the current password and logs out other sessions", async () => {
    const { client, creds, user } = await signUpVerifiedUser(app);
    const otherDevice = browser(app);
    await otherDevice
      .post(`${AUTH}/sign-in/email`)
      .send({ email: creds.email, password: creds.password })
      .expect(200);

    const wrong = await client
      .post(`${AUTH}/change-password`)
      .send({ currentPassword: "not-my-password", newPassword: "new-password-456" });
    expect(wrong.status).toBe(400);

    const ok = await client.post(`${AUTH}/change-password`).send({
      currentPassword: creds.password,
      newPassword: "new-password-456",
      revokeOtherSessions: true,
    });
    expect(ok.status).toBe(200);
    expect(JSON.stringify(ok.body)).not.toContain('"token"');

    await client.get("/api/v1/me").expect(200);
    await otherDevice.get("/api/v1/me").expect(401);
    expect((await eventsFor(user.id)).map((e) => e.type)).toContain("PASSWORD_CHANGED");

    await browser(app)
      .post(`${AUTH}/sign-in/email`)
      .send({ email: creds.email, password: "new-password-456" })
      .expect(200);
  });

  it("forgot password emails a 1-hour reset link; resetting logs out every session", async () => {
    const { client, creds, user } = await signUpVerifiedUser(app);

    const requested = await browser(app)
      .post(`${AUTH}/request-password-reset`)
      .send({ email: creds.email, redirectTo: "http://localhost:3000/reset-password" });
    expect(requested.status).toBe(200);

    const email = outbox().lastTo(creds.email);
    expect(email?.subject).toBe("Reset your AuraFit password");
    const path = linkPath(email?.text ?? "", "Reset password");
    const token = path.match(/\/reset-password\/([^?]+)/)?.[1];
    expect(token).toBeTruthy();

    const verification = await prisma.verification.findFirstOrThrow({
      where: { identifier: { contains: token } },
    });
    const minutesLeft = (verification.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutesLeft).toBeGreaterThan(58);
    expect(minutesLeft).toBeLessThanOrEqual(60);

    await browser(app)
      .post(`${AUTH}/reset-password`)
      .send({ token, newPassword: "brand-new-password" })
      .expect(200);

    await client.get("/api/v1/me").expect(401); // old session revoked
    expect((await eventsFor(user.id)).map((e) => e.type)).toContain("PASSWORD_CHANGED");
    await browser(app)
      .post(`${AUTH}/sign-in/email`)
      .send({ email: creds.email, password: "brand-new-password" })
      .expect(200);

    // A reset token works only once.
    await browser(app)
      .post(`${AUTH}/reset-password`)
      .send({ token, newPassword: "another-password-1" })
      .expect(400);
  });

  it("forgot password answers the same for unknown emails (no account enumeration)", async () => {
    const res = await browser(app)
      .post(`${AUTH}/request-password-reset`)
      .send({ email: "nobody@example.com", redirectTo: "http://localhost:3000/reset-password" });

    expect(res.status).toBe(200);
    expect(outbox().lastTo("nobody@example.com")).toBeUndefined();
  });
});

describe("rate limits", () => {
  it("blocks the 6th sign-in attempt within a minute from one IP, not other IPs", async () => {
    const attacker = browser(app, "192.0.2.66");
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await attacker
        .post(`${AUTH}/sign-in/email`)
        .send({ email: "victim@example.com", password: `guess-number-${i}` });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);

    const someoneElse = await browser(app, "192.0.2.77")
      .post(`${AUTH}/sign-in/email`)
      .send({ email: "victim@example.com", password: "guess" });
    expect(someoneElse.status).toBe(401);
  });

  it("ignores a client-sent x-client-ip header (the limiter uses the real IP)", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await browser(app, "192.0.2.88")
        .set("x-client-ip", `10.0.0.${i}`) // spoof attempt: a new IP each time
        .post(`${AUTH}/sign-in/email`)
        .send({ email: "victim@example.com", password: `guess-${i}` });
      statuses.push(res.status);
    }
    expect(statuses[5]).toBe(429);
  });

  it("limits password reset requests to 3 per 10 minutes", async () => {
    const client = browser(app);
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await client
        .post(`${AUTH}/request-password-reset`)
        .send({ email: "someone@example.com", redirectTo: "http://localhost:3000/reset-password" });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});

describe("DELETE /api/v1/me", () => {
  it("requires the correct password", async () => {
    const { client, user } = await signUpVerifiedUser(app);

    const missing = await client.delete("/api/v1/me").send({});
    expect(missing.status).toBe(422);
    expect(missing.body.errors).toEqual([
      { field: "body.password", message: "Password is required" },
    ]);

    const wrong = await client.delete("/api/v1/me").send({ password: "not-my-password" });
    expect(wrong.status).toBe(403);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).not.toBeNull();
  });

  it("allows 5 password attempts per 10 minutes, then 429 even with the right password", async () => {
    const { client, creds, user } = await signUpVerifiedUser(app);
    for (let i = 0; i < 5; i++) {
      const wrong = await client.delete("/api/v1/me").send({ password: `wrong-guess-${i}` });
      expect(wrong.status).toBe(403);
    }
    const blocked = await client.delete("/api/v1/me").send({ password: creds.password });
    expect(blocked.status).toBe(429);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).not.toBeNull();
  });

  it("deletes the account and all its data, keeps an anonymous ACCOUNT_DELETED event", async () => {
    const { client, creds, user } = await signUpVerifiedUser(app);
    await prisma.workout.create({
      data: { userId: user.id, name: "Push Day", status: "COMPLETED" },
    });
    await prisma.bodyWeightEntry.create({
      data: { userId: user.id, date: new Date("2026-12-01"), weightKg: 80 },
    });

    const res = await client.delete("/api/v1/me").send({ password: creds.password });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: "Your account and all your data have been deleted",
    });
    const cleared = (res.headers["set-cookie"] as unknown as string[]).find((c) =>
      c.startsWith("aurafit.session_token=;"),
    );
    expect(cleared).toContain("Expires=Thu, 01 Jan 1970");

    const counts = await Promise.all([
      prisma.user.count({ where: { id: user.id } }),
      prisma.session.count({ where: { userId: user.id } }),
      prisma.account.count({ where: { userId: user.id } }),
      prisma.userSettings.count({ where: { userId: user.id } }),
      prisma.workout.count({ where: { userId: user.id } }),
      prisma.bodyWeightEntry.count({ where: { userId: user.id } }),
    ]);
    expect(counts).toEqual([0, 0, 0, 0, 0, 0]);

    const deleted = await prisma.securityEvent.findMany({ where: { type: "ACCOUNT_DELETED" } });
    expect(deleted).toHaveLength(1);
    expect(deleted[0]?.userId).toBeNull();

    await client.get("/api/v1/me").expect(401);
  });
});

describe("password data never leaves the API", () => {
  it("no response in a full account lifecycle contains the hash or a password field", async () => {
    const bodies: string[] = [];
    const record = (res: { text: string; headers: Record<string, unknown> }) =>
      bodies.push(res.text, JSON.stringify(res.headers));

    const creds = newCredentials();
    const client = browser(app);
    record(await client.post(`${AUTH}/sign-up/email`).send(creds));
    record(await client.get(linkPath(outbox().lastTo(creds.email)?.text ?? "", "Verify email")));
    record(
      await client
        .post(`${AUTH}/sign-in/email`)
        .send({ email: creds.email, password: creds.password }),
    );
    record(await client.get(`${AUTH}/get-session`));
    record(await client.get("/api/v1/me"));
    record(await client.post(`${AUTH}/update-user`).send({ name: "New Name" }));

    const account = await prisma.account.findFirstOrThrow({
      where: { user: { email: creds.email }, providerId: "credential" },
    });
    const hash = account.password ?? "";
    expect(hash.length).toBeGreaterThan(20);

    const all = bodies.join("\n");
    expect(all).not.toContain(hash);
    expect(all).not.toContain(hash.split(":")[1] ?? hash); // the key part alone
    expect(all).not.toContain(creds.password);
    expect(all).not.toMatch(/"password"\s*:/);
    // The session token stays in the httpOnly cookie, never in a JSON body.
    for (const body of bodies.filter((b) => b.startsWith("{") && !b.includes("set-cookie"))) {
      expect(body).not.toMatch(/"token"\s*:/);
    }
  });
});
