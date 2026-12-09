"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resendVerificationEmail } from "@/lib/api/auth";

const schema = z.object({ email: z.email("Enter a valid email address").trim().toLowerCase() });

/** "Send the link again". With a known email it's one button; otherwise it asks for the email. */
export function ResendVerification({ email }: { email: string | null }) {
  const [state, setState] = useState<{ sent: boolean; error: string | null }>({
    sent: false,
    error: null,
  });
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email: email ?? "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setState({ sent: false, error: null });
    try {
      await resendVerificationEmail(values.email);
      setState({ sent: true, error: null });
    } catch (err) {
      setState({
        sent: false,
        error: err instanceof Error ? err.message : "Could not send the email.",
      });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {state.sent ? (
        <FormAlert tone="success">
          If that account still needs verifying, a new link is on its way.
        </FormAlert>
      ) : null}
      {state.error ? <FormAlert>{state.error}</FormAlert> : null}
      {email ? (
        <input type="hidden" {...form.register("email")} />
      ) : (
        <Field id="resend-email" label="Email" error={errors.email?.message}>
          <Input
            id="resend-email"
            type="email"
            autoComplete="email"
            inputMode="email"
            aria-invalid={!!errors.email}
            aria-describedby={describedBy("resend-email", errors.email?.message)}
            {...form.register("email")}
          />
        </Field>
      )}
      <Button type="submit" variant="outline" disabled={isSubmitting}>
        {isSubmitting ? "Sending…" : "Send the link again"}
      </Button>
    </form>
  );
}
