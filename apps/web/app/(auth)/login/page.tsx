import type { Metadata } from "next";
import { redirectIfSignedIn } from "@/lib/server/redirect-if-signed-in";
import { safeNextPath } from "@/lib/safe-next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next, reason } = await searchParams;
  await redirectIfSignedIn(next);
  return (
    <LoginForm
      next={safeNextPath(typeof next === "string" ? next : undefined)}
      suspended={reason === "suspended"}
    />
  );
}
