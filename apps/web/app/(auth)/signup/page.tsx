import type { Metadata } from "next";
import { redirectIfSignedIn } from "@/lib/server/redirect-if-signed-in";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignupPage() {
  await redirectIfSignedIn();
  return <SignupForm />;
}
