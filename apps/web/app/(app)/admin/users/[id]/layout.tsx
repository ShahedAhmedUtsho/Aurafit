import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ViewedUserShell } from "./viewed-user-shell";

export const metadata: Metadata = { title: "User · Admin", robots: { index: false } };

/** Every page under /admin/users/[id] shows that user's data, read-only. */
export default async function ViewedUserLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  const { id } = await params;
  return <ViewedUserShell userId={id}>{children}</ViewedUserShell>;
}
