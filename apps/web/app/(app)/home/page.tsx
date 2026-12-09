import { Dumbbell } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/server/session";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const session = await getSession();
  const firstName = session.status === "signed-in" ? session.me.user.name.split(" ")[0] : "";
  return (
    <>
      <PageHeader title={`Hi, ${firstName}`} description="Here's your training at a glance." />
      <EmptyState
        icon={Dumbbell}
        title="Nothing logged yet"
        description="Your workouts this week, your streak and your recent records will show up here once you log your first session."
      />
    </>
  );
}
