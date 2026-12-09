"use client";

import { passwordSchema, type MeData, type UserSettingsData } from "@aurafit/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, LogOut, Shield } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useId, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { ErrorState } from "@/components/error-state";
import { leaveSignedOut } from "@/components/providers";
import { Chip } from "@/components/filter-chips";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
import { PasswordInput } from "@/components/forms/password-input";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsClient } from "@/hooks/use-is-client";
import { useMe } from "@/hooks/use-me";
import { useSignOut } from "@/hooks/use-sign-out";
import {
  changePassword,
  deleteAccount,
  exportUrl,
  updateName,
  updateSettings,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/keys";
import { displayWeight, toKg, unitLabel } from "@/lib/units";
import { clearAllDrafts } from "@/lib/workout/drafts";
import { stopRest } from "@/lib/workout/rest-timer";

export function ProfileSettings() {
  const me = useMe();
  const signOut = useSignOut();

  if (me.isPending) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }
  if (me.isError) return <ErrorState message={me.error.message} onRetry={() => me.refetch()} />;

  return (
    <div className="grid gap-6">
      <AccountCard me={me.data} />
      <PreferencesCard settings={me.data.settings} />
      <PasswordCard />
      <ExportCard />
      {me.data.user.role === "ADMIN" ? (
        <Button variant="outline" asChild className="w-full sm:w-fit">
          <Link href="/admin">
            <Shield data-icon="inline-start" aria-hidden="true" />
            Admin tools
          </Link>
        </Button>
      ) : null}
      <DeleteAccountCard />
      <Button
        variant="outline"
        className="w-full sm:w-fit"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
      >
        <LogOut data-icon="inline-start" aria-hidden="true" />
        {signOut.isPending ? "Logging out…" : "Log out"}
      </Button>
    </div>
  );
}

/** Puts the saved settings into the cached "me" so every screen uses them at once. */
function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateSettings,
    onSuccess: (settings) => {
      qc.setQueryData<MeData>(queryKeys.me, (old) => (old ? { ...old, settings } : old));
      // Stats depend on the timezone; weights are shown in the new unit.
      void qc.invalidateQueries({ queryKey: queryKeys.stats });
    },
  });
}

// ─── Account ─────────────────────────────────────────────────────────────────

const nameSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(100, "Use at most 100 characters"),
});

function AccountCard({ me }: { me: MeData }) {
  const id = useId();
  const qc = useQueryClient();
  const form = useForm<z.infer<typeof nameSchema>>({
    resolver: zodResolver(nameSchema),
    defaultValues: { name: me.user.name },
  });
  const { register, handleSubmit, formState, setError, reset } = form;
  const { errors, isSubmitting, isDirty } = formState;

  const onSubmit = handleSubmit(async ({ name }) => {
    try {
      await updateName(name);
      qc.setQueryData<MeData>(queryKeys.me, (old) =>
        old ? { ...old, user: { ...old.user, name } } : old,
      );
      reset({ name });
      toast.success("Name saved");
    } catch (err) {
      setError("name", { message: err instanceof ApiError ? err.message : "Try again." });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
          Account
          {me.user.role === "ADMIN" ? <Badge>Admin</Badge> : null}
        </CardTitle>
        <CardDescription className="break-all">{me.user.email}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={onSubmit}
          noValidate
          className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
        >
          <Field id={`${id}-name`} label="Name" error={errors.name?.message}>
            <Input
              id={`${id}-name`}
              autoComplete="name"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={describedBy(`${id}-name`, errors.name?.message)}
              {...register("name")}
            />
          </Field>
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? "Saving…" : "Save name"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ─── Preferences ─────────────────────────────────────────────────────────────

const prefsSchema = z.object({
  unit: z.enum(["KG", "LB"]),
  increment: z
    .string()
    .trim()
    .refine((v) => Number.isFinite(Number(v)) && Number(v) > 0, "Enter a number above 0"),
  rest: z
    .string()
    .trim()
    .refine(
      (v) => Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 3600,
      "Use 0 to 3600 seconds",
    ),
  timezone: z.string().min(1, "Choose a timezone"),
});
type PrefsValues = z.infer<typeof prefsSchema>;

function timeZones(current: string): string[] {
  const all =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return all.includes(current) ? all : [current, ...all];
}

function PreferencesCard({ settings }: { settings: UserSettingsData }) {
  const id = useId();
  const save = useSaveSettings();
  const zones = useMemo(() => timeZones(settings.timezone), [settings.timezone]);
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const form = useForm<PrefsValues>({
    resolver: zodResolver(prefsSchema),
    defaultValues: {
      unit: settings.unit,
      increment: String(displayWeight(settings.defaultIncrementKg, settings.unit)),
      rest: String(settings.defaultRestSeconds),
      timezone: settings.timezone,
    },
  });
  const { register, handleSubmit, formState, setError, reset, control, setValue, getValues } = form;
  const { errors, isSubmitting, isDirty } = formState;
  const unit = useWatch({ control, name: "unit" });
  const timezone = useWatch({ control, name: "timezone" });

  const onSubmit = handleSubmit(async (v) => {
    try {
      const saved = await save.mutateAsync({
        unit: v.unit,
        defaultIncrementKg: toKg(Number(v.increment), v.unit),
        defaultRestSeconds: Number(v.rest),
        timezone: v.timezone,
      });
      reset({
        unit: saved.unit,
        increment: String(displayWeight(saved.defaultIncrementKg, saved.unit)),
        rest: String(saved.defaultRestSeconds),
        timezone: saved.timezone,
      });
      toast.success("Preferences saved");
    } catch (err) {
      if (err instanceof ApiError) {
        const map = {
          defaultIncrementKg: "increment",
          defaultRestSeconds: "rest",
          timezone: "timezone",
        } as const;
        let shown = false;
        for (const [api, field] of Object.entries(map)) {
          const message = err.fieldError(api);
          if (message) {
            setError(field as keyof PrefsValues, { message });
            shown = true;
          }
        }
        if (!shown) setError("root", { message: err.message });
      } else {
        setError("root", { message: "Something went wrong. Try again." });
      }
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Preferences</CardTitle>
        <CardDescription>Used across workouts, routines and charts.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <form onSubmit={onSubmit} noValidate className="grid gap-5">
          {errors.root?.message ? <FormAlert>{errors.root.message}</FormAlert> : null}
          <div className="grid gap-2">
            <span id={`${id}-unit-label`} className="text-sm font-medium">
              Units
            </span>
            <Controller
              control={control}
              name="unit"
              render={({ field }) => (
                <div role="group" aria-labelledby={`${id}-unit-label`} className="flex gap-2">
                  {(["KG", "LB"] as const).map((u) => (
                    <Chip
                      key={u}
                      active={field.value === u}
                      onClick={() => {
                        if (field.value === u) return;
                        // Keep the increment the same weight, shown in the new unit.
                        const current = Number(getValues("increment"));
                        if (Number.isFinite(current) && current > 0) {
                          const kg = toKg(current, field.value);
                          setValue("increment", String(displayWeight(kg, u)), {
                            shouldDirty: true,
                          });
                        }
                        field.onChange(u);
                      }}
                    >
                      {u === "KG" ? "Kilograms (kg)" : "Pounds (lb)"}
                    </Chip>
                  ))}
                </div>
              )}
            />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id={`${id}-increment`}
              label={`Weight increment (${unitLabel(unit)})`}
              hint="How much the + and − buttons add."
              error={errors.increment?.message}
            >
              <Input
                id={`${id}-increment`}
                inputMode="decimal"
                aria-invalid={Boolean(errors.increment)}
                aria-describedby={describedBy(
                  `${id}-increment`,
                  errors.increment?.message,
                  "How much the + and − buttons add.",
                )}
                {...register("increment")}
              />
            </Field>
            <Field
              id={`${id}-rest`}
              label="Default rest (seconds)"
              hint="For exercises without their own rest time."
              error={errors.rest?.message}
            >
              <Input
                id={`${id}-rest`}
                inputMode="numeric"
                aria-invalid={Boolean(errors.rest)}
                aria-describedby={describedBy(
                  `${id}-rest`,
                  errors.rest?.message,
                  "For exercises without their own rest time.",
                )}
                {...register("rest")}
              />
            </Field>
          </div>
          <Field
            id={`${id}-tz`}
            label="Timezone"
            hint="Decides where your days and weeks start in stats."
            error={errors.timezone?.message}
            action={
              deviceZone && deviceZone !== timezone ? (
                <button
                  type="button"
                  className="min-h-11 text-sm font-medium text-primary hover:underline md:min-h-0"
                  onClick={() => setValue("timezone", deviceZone, { shouldDirty: true })}
                >
                  Use this device&apos;s ({deviceZone})
                </button>
              ) : undefined
            }
          >
            <NativeSelect
              id={`${id}-tz`}
              aria-invalid={Boolean(errors.timezone)}
              aria-describedby={describedBy(
                `${id}-tz`,
                errors.timezone?.message,
                "Decides where your days and weeks start in stats.",
              )}
              {...register("timezone")}
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replaceAll("_", " ")}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Button type="submit" className="w-full sm:w-fit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? "Saving…" : "Save preferences"}
          </Button>
        </form>
        <ThemePicker />
      </CardContent>
    </Card>
  );
}

/**
 * Applies at once on this device. Light and dark are also saved to the account;
 * "Device" follows the system setting and stays on this device only.
 */
function ThemePicker() {
  const id = useId();
  const { theme, setTheme } = useTheme();
  const mounted = useIsClient();
  const save = useSaveSettings();

  const choose = (value: "light" | "dark" | "system") => {
    setTheme(value);
    if (value !== "system") {
      save.mutate(
        { theme: value === "dark" ? "DARK" : "LIGHT" },
        { onError: () => toast.error("Couldn't save the theme to your account") },
      );
    }
  };

  return (
    <div className="grid gap-2 border-t pt-5">
      <span id={`${id}-label`} className="text-sm font-medium">
        Theme
      </span>
      <div role="group" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
        {(
          [
            ["light", "Light"],
            ["dark", "Dark"],
            ["system", "Match device"],
          ] as const
        ).map(([value, label]) => (
          <Chip key={value} active={mounted && theme === value} onClick={() => choose(value)}>
            {label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

// ─── Password ────────────────────────────────────────────────────────────────

const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordSchema,
    confirm: z.string(),
    revokeOtherSessions: z.boolean(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "The passwords don't match",
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password you aren't using now",
  });
type PasswordValues = z.infer<typeof passwordFormSchema>;

function PasswordCard() {
  const id = useId();
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "", revokeOtherSessions: true },
  });
  const { register, handleSubmit, formState, setError, reset } = form;
  const { errors, isSubmitting } = formState;

  const onSubmit = handleSubmit(async (v) => {
    try {
      await changePassword({
        currentPassword: v.currentPassword,
        newPassword: v.newPassword,
        revokeOtherSessions: v.revokeOtherSessions,
      });
      reset();
      toast.success(
        v.revokeOtherSessions
          ? "Password changed. Other devices were logged out."
          : "Password changed",
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_PASSWORD") {
        setError("currentPassword", { message: "That isn't your current password" });
      } else {
        setError("root", {
          message: err instanceof ApiError ? err.message : "Something went wrong. Try again.",
        });
      }
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Password</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {errors.root?.message ? <FormAlert>{errors.root.message}</FormAlert> : null}
          <Field
            id={`${id}-current`}
            label="Current password"
            error={errors.currentPassword?.message}
          >
            <PasswordInput
              id={`${id}-current`}
              autoComplete="current-password"
              aria-invalid={Boolean(errors.currentPassword)}
              aria-describedby={describedBy(`${id}-current`, errors.currentPassword?.message)}
              {...register("currentPassword")}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={`${id}-new`} label="New password" error={errors.newPassword?.message}>
              <PasswordInput
                id={`${id}-new`}
                autoComplete="new-password"
                aria-invalid={Boolean(errors.newPassword)}
                aria-describedby={describedBy(`${id}-new`, errors.newPassword?.message)}
                {...register("newPassword")}
              />
            </Field>
            <Field id={`${id}-confirm`} label="Repeat new password" error={errors.confirm?.message}>
              <PasswordInput
                id={`${id}-confirm`}
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirm)}
                aria-describedby={describedBy(`${id}-confirm`, errors.confirm?.message)}
                {...register("confirm")}
              />
            </Field>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              {...register("revokeOtherSessions")}
            />
            Log out my other devices
          </label>
          <Button type="submit" className="w-full sm:w-fit" disabled={isSubmitting}>
            {isSubmitting ? "Changing…" : "Change password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ─── Export ──────────────────────────────────────────────────────────────────

function ExportCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Your data</CardTitle>
        <CardDescription>
          Download everything you&apos;ve logged: workouts, sets, routines, records and body weight.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <a href={exportUrl("json")} download>
            <Download data-icon="inline-start" aria-hidden="true" />
            Everything (JSON)
          </a>
        </Button>
        <Button variant="outline" asChild>
          <a href={exportUrl("csv")} download>
            <Download data-icon="inline-start" aria-hidden="true" />
            Sets (CSV)
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}

// ─── Delete account ──────────────────────────────────────────────────────────

const deleteSchema = z.object({
  confirmText: z.string().refine((v) => v.trim() === "DELETE", "Type DELETE in capital letters"),
  password: z.string().min(1, "Enter your password"),
});
type DeleteValues = z.infer<typeof deleteSchema>;

function DeleteAccountCard() {
  const id = useId();
  const [open, setOpen] = useState(false);
  const form = useForm<DeleteValues>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { confirmText: "", password: "" },
  });
  const { register, handleSubmit, formState, setError, reset } = form;
  const { errors, isSubmitting } = formState;

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      await deleteAccount({ password });
      // No qc.clear(): the full page load drops the cache. Late 401s from
      // queries still mounted are ignored while we leave.
      clearAllDrafts();
      stopRest();
      leaveSignedOut("/");
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setError("password", { message: "That password isn't right" });
      } else {
        setError("root", {
          message: err instanceof ApiError ? err.message : "Something went wrong. Try again.",
        });
      }
    }
  });

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-lg">Delete account</CardTitle>
        <CardDescription>
          Removes your account and everything in it, for good. Export your data first if you want to
          keep it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          Delete my account
        </Button>
      </CardContent>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) reset();
        }}
      >
        <AlertDialogContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                All workouts, routines, records and body weight entries are deleted. This can&apos;t
                be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {errors.root?.message ? <FormAlert>{errors.root.message}</FormAlert> : null}
            <Field
              id={`${id}-confirm`}
              label="Type DELETE to confirm"
              error={errors.confirmText?.message}
            >
              <Input
                id={`${id}-confirm`}
                autoComplete="off"
                autoCapitalize="characters"
                aria-invalid={Boolean(errors.confirmText)}
                aria-describedby={describedBy(`${id}-confirm`, errors.confirmText?.message)}
                {...register("confirmText")}
              />
            </Field>
            <Field id={`${id}-password`} label="Your password" error={errors.password?.message}>
              <PasswordInput
                id={`${id}-password`}
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={describedBy(`${id}-password`, errors.password?.message)}
                {...register("password")}
              />
            </Field>
            <AlertDialogFooter>
              <AlertDialogCancel type="button">Keep my account</AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting ? "Deleting…" : "Delete everything"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
