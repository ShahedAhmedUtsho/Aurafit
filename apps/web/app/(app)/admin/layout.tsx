import type { ReactNode } from "react";
import { Forbidden } from "@/components/forbidden";
import { getSession } from "@/lib/server/session";

/** Admin pages: a 403 for everyone else. The API enforces the role on every admin request too. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (session.status !== "signed-in" || session.me.user.role !== "ADMIN") return <Forbidden />;
  return children;
}
