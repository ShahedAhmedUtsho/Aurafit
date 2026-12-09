"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthCard } from "@/components/auth/auth-card";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestPasswordReset } from "@/lib/api/auth";

const schema = z.object({ email: z.email("Enter a valid email address").trim().toLowerCase() });

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setError(null);
    try {
      await requestPasswordReset(email);
      setSentTo(email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  });

  const backToLogin = (
    <Link href="/login" className="font-medium text-primary hover:underline">
      Back to log in
    </Link>
  );

  if (sentTo) {
    // The same message whether or not the account exists, so emails can't be probed.
    return (
      <AuthCard
        icon={MailCheck}
        iconTone="brand"
        title="Check your email"
        description={
          <>
            If an account exists for <span className="font-medium text-foreground">{sentTo}</span>,
            we sent a link to reset the password. It works for 1 hour.
          </>
        }
        footer={backToLogin}
      >
        {process.env.NODE_ENV === "development" ? (
          <p className="rounded-lg bg-muted p-3 text-sm">
            Development: emails aren&apos;t sent. The link is printed in the API console.
          </p>
        ) : null}
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Forgot your password?"
      description="Enter the email you signed up with and we'll send you a link to set a new one."
      footer={backToLogin}
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        {error ? <FormAlert>{error}</FormAlert> : null}
        <Field id="email" label="Email" error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoFocus
            aria-invalid={!!errors.email}
            aria-describedby={describedBy("email", errors.email?.message)}
            {...form.register("email")}
          />
        </Field>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? "Sending…" : "Send reset link"}
        </Button>
      </form>
    </AuthCard>
  );
}
