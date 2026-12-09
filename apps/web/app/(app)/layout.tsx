import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { getSession } from "@/lib/server/session";

/** Every page in here needs a signed-in user. The API checks each request again. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (session.status === "suspended") redirect("/login?reason=suspended");
  if (session.status === "signed-out") {
    const path = (await headers()).get("x-pathname");
    redirect(path ? `/login?next=${encodeURIComponent(path)}` : "/login");
  }
  return <AppShell initialMe={session.me}>{children}</AppShell>;
}
