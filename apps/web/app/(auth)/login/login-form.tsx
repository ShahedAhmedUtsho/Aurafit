"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthCard } from "@/components/auth/auth-card";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resendVerificationEmail, signIn } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";

const loginSchema = z.object({
  email: z.email("Enter a valid email address").trim().toLowerCase(),
  password: z.string().min(1, "Enter your password"),
});

type Problem = { kind: "error"; message: string } | { kind: "unverified"; email: string };

export function LoginForm({ next, suspended }: { next: string; suspended: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<Problem | null>(
    suspended
      ? {
          kind: "error",
          message: "This account is suspended. Contact support if you think this is a mistake.",
        }
      : null,
  );
  const [resent, setResent] = useState(false);

  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setProblem(null);
    setResent(false);
    try {
      await signIn({ email, password, rememberMe: true });
      queryClient.clear();
      router.replace(next);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        setProblem({ kind: "unverified", email });
      } else if (err instanceof ApiError && err.status === 401) {
        setProblem({
          kind: "error",
          message: "That email and password don't match. Check them and try again.",
        });
      } else {
        setProblem({
          kind: "error",
          message: err instanceof Error ? err.message : "Something went wrong.",
        });
      }
    }
  });

  async function resend(email: string) {
    try {
      await resendVerificationEmail(email);
      setResent(true);
    } catch (err) {
      setProblem({
        kind: "error",
        message: err instanceof Error ? err.message : "Could not send the email.",
      });
    }
  }

  return (
    <AuthCard
      title="Log in"
      description="Welcome back. Pick up where you left off."
      footer={
        <>
          New to AuraFit?{" "}
          <Link href="/signup" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        {problem?.kind === "error" ? <FormAlert>{problem.message}</FormAlert> : null}
        {problem?.kind === "unverified" ? (
          <FormAlert tone={resent ? "success" : "error"}>
            {resent ? (
              <p>We sent a new verification link to {problem.email}.</p>
            ) : (
              <>
                <p>Verify your email address before logging in. Check your inbox for the link.</p>
                <button
                  type="button"
                  onClick={() => resend(problem.email)}
                  className="w-fit font-semibold underline underline-offset-4"
                >
                  Send the link again
                </button>
              </>
            )}
          </FormAlert>
        ) : null}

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

        <Field
          id="password"
          label="Password"
          error={errors.password?.message}
          action={
            <Link
              href="/forgot-password"
              className="-my-3 inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            id="password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            aria-describedby={describedBy("password", errors.password?.message)}
            {...form.register("password")}
          />
        </Field>

        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </AuthCard>
  );
}
