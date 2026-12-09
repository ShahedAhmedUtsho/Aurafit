import { env } from "../config/env.js";
import { logger } from "./logger.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/**
 * Development: print the email (with its link) to the API console instead of sending it.
 * This deliberately shows verification/reset links so you can click them locally.
 * In production it runs only with an explicit EMAIL_TRANSPORT=console (local Docker runs).
 */
class ConsoleEmailSender implements EmailSender {
  async send({ to, subject, text }: EmailMessage) {
    console.log(
      [
        "",
        "──────────── DEV EMAIL (not sent) ────────────",
        `To:      ${to}`,
        `Subject: ${subject}`,
        "",
        text,
        "──────────────────────────────────────────────",
        "",
      ].join("\n"),
    );
  }
}

/** Tests: keep emails in memory so tests can read the links. */
export class MemoryEmailSender implements EmailSender {
  readonly outbox: EmailMessage[] = [];

  async send(message: EmailMessage) {
    this.outbox.push(message);
  }

  /** The most recent email sent to an address. */
  lastTo(to: string) {
    return this.outbox.findLast((m) => m.to === to);
  }
}

/** Production: Resend's REST API (https://resend.com/docs/api-reference/emails/send-email). */
class ResendEmailSender implements EmailSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send({ to, subject, text, html }: EmailMessage) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: this.from, to, subject, text, html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // Log the status only: the response can echo the recipient and message.
      logger.error({ status: res.status }, "Resend rejected an email");
      throw new Error(`Email sending failed with status ${res.status}`);
    }
  }
}

function createEmailSender(): EmailSender {
  if (env.NODE_ENV === "test") return new MemoryEmailSender();
  if (env.EMAIL_TRANSPORT !== "console" && env.RESEND_API_KEY) {
    return new ResendEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM);
  }
  if (env.NODE_ENV === "production") {
    // Allowed only through an explicit EMAIL_TRANSPORT=console (see config/env.ts).
    logger.warn(
      "EMAIL_TRANSPORT=console: emails, including sign-in links, are printed to this log " +
        "and never sent. Use this only for a local production build, never on a real server.",
    );
  }
  return new ConsoleEmailSender();
}

export const emailSender = createEmailSender();

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function linkEmail(
  to: string,
  subject: string,
  intro: string,
  action: string,
  url: string,
  outro: string,
) {
  return {
    to,
    subject,
    text: `${intro}\n\n${action}: ${url}\n\n${outro}`,
    html:
      `<p>${escapeHtml(intro)}</p>` +
      `<p><a href="${escapeHtml(url)}">${escapeHtml(action)}</a></p>` +
      `<p>${escapeHtml(outro)}</p>`,
  };
}

export function verificationEmail(to: string, name: string, url: string): EmailMessage {
  return linkEmail(
    to,
    "Verify your AuraFit email",
    `Hi ${name}, welcome to AuraFit! Please confirm your email address.`,
    "Verify email",
    url,
    "This link expires in 24 hours. If you did not sign up, ignore this email.",
  );
}

export function passwordResetEmail(to: string, name: string, url: string): EmailMessage {
  return linkEmail(
    to,
    "Reset your AuraFit password",
    `Hi ${name}, we received a request to reset your password.`,
    "Reset password",
    url,
    "This link expires in 1 hour. If you did not ask for this, ignore this email; your password stays the same.",
  );
}
