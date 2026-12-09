import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export const USER_ROLES = ["USER", "ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`);

/** Sign-up form (the web app validates with this; Better Auth enforces the same lengths). */
export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.email("Enter a valid email address").trim().toLowerCase(),
  password: passwordSchema,
});
export type SignUpInput = z.infer<typeof signUpSchema>;

/** DELETE /api/v1/me: the current password confirms the deletion. */
export const deleteAccountSchema = z.object({
  password: z
    .string({ error: "Password is required" })
    .min(1, "Password is required")
    .max(PASSWORD_MAX_LENGTH),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

/** The logged-in user as returned by GET /api/v1/me. Never includes password data. */
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

export interface UserSettingsData {
  unit: "KG" | "LB";
  defaultIncrementKg: number;
  defaultRestSeconds: number;
  theme: "LIGHT" | "DARK";
  timezone: string;
}

export interface MeData {
  user: CurrentUser;
  settings: UserSettingsData;
}
