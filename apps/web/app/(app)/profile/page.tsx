import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProfileSummary } from "./profile-summary";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="Profile" description="Your account." />
      <ProfileSummary />
    </>
  );
}
