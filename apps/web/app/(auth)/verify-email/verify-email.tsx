"use client";

import { CircleCheck, Link2Off, MailCheck } from "lucide-react";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { ResendVerification } from "@/components/auth/resend-verification";
import { Button } from "@/components/ui/button";
import { useClientValue } from "@/hooks/use-is-client";
import { readPendingEmail } from "@/lib/pending-email";

const ERRORS: Record<string, string> = {
  TOKEN_EXPIRED: "This link has expired. Links work for 24 hours.",
  INVALID_TOKEN: "This link isn't valid. It may have been copied only in part, or already used.",
  USER_NOT_FOUND: "We couldn't find the account for this link.",
};

export function VerifyEmail({ verified, error }: { verified?: boolean; error?: string }) {
  const email = useClientValue(readPendingEmail, null);

  if (error) {
    return (
      <AuthCard
        icon={Link2Off}
        iconTone="error"
        title="That link didn't work"
        description={ERRORS[error] ?? "Something went wrong with this link."}
        footer={
          <Link href="/login" className="font-medium text-primary hover:underline">
            Back to log in
          </Link>
        }
      >
        <p className="mb-4 text-sm text-muted-foreground">
          Enter your email and we&apos;ll send a fresh link.
        </p>
        <ResendVerification email={null} />
      </AuthCard>
    );
  }

  if (verified) {
    return (
      <AuthCard
        icon={CircleCheck}
        iconTone="success"
        title="Email verified"
        description="Your account is ready. You're logged in on this device."
      >
        <Button asChild size="lg" className="w-full">
          <Link href="/home">Continue to AuraFit</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      icon={MailCheck}
      iconTone="brand"
      title="Check your inbox"
      description={
        <>
          We sent a verification link to{" "}
          {email ? (
            <span className="font-medium text-foreground">{email}</span>
          ) : (
            "your email address"
          )}
          . Open it to finish creating your account. It works for 24 hours.
        </>
      }
      footer={
        <>
          Already verified?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Log in
          </Link>
        </>
      }
    >
      {process.env.NODE_ENV === "development" ? (
        <p className="mb-4 rounded-lg bg-muted p-3 text-sm">
          Development: emails aren&apos;t sent. The link is printed in the API console.
        </p>
      ) : null}
      <p className="mb-4 text-sm text-muted-foreground">No email? Check your spam folder, or:</p>
      <ResendVerification email={email} />
    </AuthCard>
  );
}
