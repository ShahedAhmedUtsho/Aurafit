import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { resetDatabase, signUpVerifiedUser } from "./helpers/auth.js";
import { type Library, seedLibrary, signUpAdmin } from "./helpers/fixtures.js";

const app = createApp();
let lib: Library;

beforeEach(async () => {
  await resetDatabase();
  lib = await seedLibrary();
});

describe("admin endpoints are admin only", () => {
  it.each([
    ["get", "/api/v1/admin/users"],
    ["get", "/api/v1/admin/exercises"],
    ["post", "/api/v1/admin/users/abc/suspend"],
    ["post", "/api/v1/admin/users/abc/unsuspend"],
  ] as const)("%s %s: 401 logged out, 403 for a normal user", async (method, path) => {
    expect((await request(app)[method](path)).status).toBe(401);
    const { client } = await signUpVerifiedUser(app);
    expect((await client[method](path)).status).toBe(403);
  });
});

describe("GET /api/v1/admin/users", () => {
  it("lists users with search, status filter and pagination", async () => {
    const admin = await signUpAdmin(app);
    const alice = await signUpVerifiedUser(app, {
      name: "Alice Strong",
      email: `alice-${Date.now()}@example.com`,
      password: "correct-horse-battery",
    });
    await signUpVerifiedUser(app);
    await prisma.user.update({ where: { id: alice.user.id }, data: { status: "SUSPENDED" } });

    const all = await admin.client.get("/api/v1/admin/users?limit=2");
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    expect(Object.keys(all.body.data[0]).sort()).toEqual(
      [
        "createdAt",
        "email",
        "emailVerified",
        "id",
        "name",
        "role",
        "status",
        "workoutCount",
      ].sort(),
    );

    const search = await admin.client.get("/api/v1/admin/users?search=ALICE");
    expect(search.body.data.map((u: { id: string }) => u.id)).toEqual([alice.user.id]);

    const byEmail = await admin.client.get(
      `/api/v1/admin/users?search=${encodeURIComponent(alice.creds.email)}`,
    );
    expect(byEmail.body.meta.total).toBe(1);

    const suspended = await admin.client.get("/api/v1/admin/users?status=SUSPENDED");
    expect(suspended.body.data.map((u: { id: string }) => u.id)).toEqual([alice.user.id]);

    const bad = await admin.client.get("/api/v1/admin/users?status=GONE&limit=500");
    expect(bad.status).toBe(422);
  });
});

describe("suspend and unsuspend", () => {
  it("suspends: logs the user out, blocks login, writes a security event", async () => {
    const admin = await signUpAdmin(app);
    const victim = await signUpVerifiedUser(app);
    await victim.client.get("/api/v1/me").expect(200);

    const res = await admin.client
      .post(`/api/v1/admin/users/${victim.user.id}/suspend`)
      .set("User-Agent", "Admin-Browser/2.0");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: victim.user.id, status: "SUSPENDED" });

    expect(await prisma.session.count({ where: { userId: victim.user.id } })).toBe(0);
    expect((await victim.client.get("/api/v1/me")).status).toBe(401);
    const signIn = await victim.client
      .post("/api/v1/auth/sign-in/email")
      .send({ email: victim.creds.email, password: victim.creds.password });
    expect(signIn.status).not.toBe(200);

    const events = await prisma.securityEvent.findMany({
      where: { userId: victim.user.id, type: "ACCOUNT_SUSPENDED" },
    });
    expect(events).toHaveLength(1);
    expect(events[0]?.userAgent).toBe("Admin-Browser/2.0");

    // Repeating it is a no-op: no second event.
    await admin.client.post(`/api/v1/admin/users/${victim.user.id}/suspend`).expect(200);
    expect(
      await prisma.securityEvent.count({
        where: { userId: victim.user.id, type: "ACCOUNT_SUSPENDED" },
      }),
    ).toBe(1);
  });

  it("unsuspends: the user can log in again, event recorded", async () => {
    const admin = await signUpAdmin(app);
    const victim = await signUpVerifiedUser(app);
    await admin.client.post(`/api/v1/admin/users/${victim.user.id}/suspend`).expect(200);

    const res = await admin.client.post(`/api/v1/admin/users/${victim.user.id}/unsuspend`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("ACTIVE");
    expect(
      await prisma.securityEvent.count({
        where: { userId: victim.user.id, type: "ACCOUNT_UNSUSPENDED" },
      }),
    ).toBe(1);

    await victim.client
      .post("/api/v1/auth/sign-in/email")
      .send({ email: victim.creds.email, password: victim.creds.password })
      .expect(200);
    await victim.client.get("/api/v1/me").expect(200);
  });

  it("refuses self, other admins and unknown users", async () => {
    const admin = await signUpAdmin(app);
    const other = await signUpAdmin(app);

    expect((await admin.client.post(`/api/v1/admin/users/${admin.user.id}/suspend`)).status).toBe(
      400,
    );
    expect((await admin.client.post(`/api/v1/admin/users/${other.user.id}/suspend`)).status).toBe(
      403,
    );
    expect((await admin.client.post("/api/v1/admin/users/nope/suspend")).status).toBe(404);
    expect(await prisma.user.count({ where: { status: "SUSPENDED" } })).toBe(0);
    expect(await prisma.securityEvent.count({ where: { type: "ACCOUNT_SUSPENDED" } })).toBe(0);
  });
});

describe("GET /api/v1/admin/exercises", () => {
  it("lists only shared exercises, filtered by archive state and search", async () => {
    const admin = await signUpAdmin(app);
    await admin.client
      .post("/api/v1/exercises")
      .send({ name: "Admin Custom Lift", type: "WEIGHT_REPS", equipment: "OTHER" })
      .expect(201);
    await admin.client
      .post(`/api/v1/admin/exercises/${lib.exercises.plank.id}/archive`)
      .expect(200);

    const names = (body: { data: { name: string }[] }) => body.data.map((e) => e.name);

    const active = await admin.client.get("/api/v1/admin/exercises");
    expect(active.status).toBe(200);
    expect(names(active.body)).not.toContain("Admin Custom Lift");
    expect(names(active.body)).not.toContain("Plank");

    const archived = await admin.client.get("/api/v1/admin/exercises?archived=archived");
    expect(names(archived.body)).toEqual(["Plank"]);

    const all = await admin.client.get("/api/v1/admin/exercises?archived=all&search=pl");
    expect(names(all.body)).toEqual(["Plank"]);
  });
});
