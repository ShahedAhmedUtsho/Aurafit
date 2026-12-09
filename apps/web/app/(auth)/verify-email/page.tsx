import type { Metadata } from "next";
import { VerifyEmail } from "./verify-email";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { verified, error } = await searchParams;
  // The API sends people here from the email link: ?verified=1 on success, &error=... on failure.
  const state = typeof error === "string" ? { error } : verified === "1" ? { verified: true } : {};
  return <VerifyEmail {...state} />;
}
