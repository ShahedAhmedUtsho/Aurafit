import type { Express } from "express";
import request from "supertest";
import { expect } from "vitest";
import { emailSender, MemoryEmailSender } from "../../src/lib/email.js";
import { prisma } from "../../src/lib/prisma.js";

export const ORIGIN = "http://localhost:3000";
export const AUTH = "/api/v1/auth";

let ipCounter = 0;
/** A fresh fake client IP, so rate limits never leak between tests. */
export function nextIp() {
  ipCounter += 1;
  return `203.0.113.${ipCounter % 250}`;
}

/** The in-memory outbox that the email sender uses in tests. */
export function outbox(): MemoryEmailSender {
  if (!(emailSender instanceof MemoryEmailSender))
    throw new Error("Expected MemoryEmailSender in tests");
  return emailSender;
}

/** Remove all users and auth data (cascades to every user-owned table). */
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "User", "Verification", "RateLimit", "SecurityEvent" RESTART IDENTITY CASCADE',
  );
  outbox().outbox.length = 0;
}

/** A browser-like client: keeps cookies, sends the web Origin and its own IP. */
export function browser(app: Express, ip = nextIp()) {
  return request
    .agent(app)
    .set("Origin", ORIGIN)
    .set("X-Forwarded-For", ip)
    .set("User-Agent", "AuraFit-Test/1.0");
}
export type Browser = ReturnType<typeof browser>;

/** Path + query of a link from an email (links point at the web origin). */
export function linkPath(text: string, label: string) {
  const match = text.match(new RegExp(`${label}: (\\S+)`));
  if (!match?.[1]) throw new Error(`No "${label}" link in email`);
  const url = new URL(match[1]);
  return `${url.pathname}${url.search}`;
}

let userCounter = 0;
export function newCredentials() {
  userCounter += 1;
  return {
    name: `Lifter ${userCounter}`,
    email: `lifter${userCounter}-${Date.now()}@example.com`,
    password: "correct-horse-battery",
  };
}

/** Sign up, open the verification link, and log in. Returns the logged-in browser. */
export async function signUpVerifiedUser(app: Express, creds = newCredentials()) {
  const client = browser(app);
  const signUp = await client.post(`${AUTH}/sign-up/email`).send(creds);
  expect(signUp.status).toBe(200);

  const email = outbox().lastTo(creds.email);
  if (!email) throw new Error("No verification email was sent");
  await client.get(linkPath(email.text, "Verify email")).expect(302);

  const signIn = await client
    .post(`${AUTH}/sign-in/email`)
    .send({ email: creds.email, password: creds.password });
  expect(signIn.status).toBe(200);
  const setCookie = signIn.headers["set-cookie"] as unknown as string[];
  const cookie = setCookie
    .filter((c) => c.startsWith("aurafit."))
    .map((c) => c.split(";")[0])
    .join("; ");

  const user = await prisma.user.findUniqueOrThrow({ where: { email: creds.email } });
  return { client, creds, user, cookie };
}
