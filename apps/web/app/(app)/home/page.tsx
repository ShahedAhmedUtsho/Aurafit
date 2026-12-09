import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/server/session";
import { HomeDashboard } from "./home-dashboard";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const session = await getSession();
  const firstName = session.status === "signed-in" ? session.me.user.name.split(" ")[0] : "";
  return (
    <>
      <PageHeader title={`Hi, ${firstName}`} description="Here's your training at a glance." />
      <HomeDashboard />
    </>
  );
}
