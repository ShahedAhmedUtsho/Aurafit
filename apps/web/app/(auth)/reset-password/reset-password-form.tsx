"use client";

import { PASSWORD_MIN_LENGTH, passwordSchema } from "@aurafit/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, Link2Off } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthCard } from "@/components/auth/auth-card";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { resetPassword } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "The passwords don't match",
  });

const HINT = `At least ${PASSWORD_MIN_LENGTH} characters.`;

function InvalidLink() {
  return (
    <AuthCard
      icon={Link2Off}
      iconTone="error"
      title="This reset link doesn't work"
      description="It may have expired (links work for 1 hour) or already been used. Ask for a new one."
    >
      <Button asChild size="lg" className="w-full">
        <Link href="/forgot-password">Send a new link</Link>
      </Button>
    </AuthCard>
  );
}

export function ResetPasswordForm({ token }: { token: string | null }) {
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirm: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ password }) => {
    if (!token) return;
    setError(null);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_TOKEN") setExpired(true);
      else setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  });

  if (!token || expired) return <InvalidLink />;

  if (done) {
    return (
      <AuthCard
        icon={CircleCheck}
        iconTone="success"
        title="Password changed"
        description="For your safety, you've been logged out on all devices. Log in with your new password."
      >
        <Button asChild size="lg" className="w-full">
          <Link href="/login">Log in</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Set a new password"
      description="Choose a password you don't use anywhere else."
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        {error ? <FormAlert>{error}</FormAlert> : null}
        <Field id="password" label="New password" error={errors.password?.message} hint={HINT}>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            autoFocus
            aria-invalid={!!errors.password}
            aria-describedby={describedBy("password", errors.password?.message, HINT)}
            {...form.register("password")}
          />
        </Field>
        <Field id="confirm" label="Confirm new password" error={errors.confirm?.message}>
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            aria-invalid={!!errors.confirm}
            aria-describedby={describedBy("confirm", errors.confirm?.message)}
            {...form.register("confirm")}
          />
        </Field>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Save new password"}
        </Button>
      </form>
    </AuthCard>
  );
}
