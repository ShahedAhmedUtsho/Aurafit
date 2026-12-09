import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProfileSettings } from "./profile-settings";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="Profile" description="Your account, preferences and data." />
      <ProfileSettings />
    </>
  );
}
