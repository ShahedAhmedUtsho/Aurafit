/** Sign-up, sign-in and the rest of the account flows (Better Auth under /api/v1/auth). */
import type {
  DeleteAccountInput,
  MeData,
  SettingsUpdateInput,
  SignUpInput,
  UserSettingsData,
} from "@aurafit/shared";
import { api, request } from "./client";

const AUTH = "/api/v1/auth";

/** Where the verification link sends the user back to (the API appends ?error=... on failure). */
export const VERIFY_CALLBACK = "/verify-email?verified=1";
/** Where the reset link sends the user (the API appends ?token=... or ?error=...). */
export const RESET_CALLBACK = "/reset-password";

export function signUp(input: SignUpInput) {
  return request<unknown>(`${AUTH}/sign-up/email`, {
    method: "POST",
    body: { ...input, callbackURL: VERIFY_CALLBACK },
  });
}

export function signIn(input: { email: string; password: string; rememberMe: boolean }) {
  return request<unknown>(`${AUTH}/sign-in/email`, { method: "POST", body: input });
}

export function signOut() {
  return request<unknown>(`${AUTH}/sign-out`, { method: "POST", body: {} });
}

export function resendVerificationEmail(email: string) {
  return request<unknown>(`${AUTH}/send-verification-email`, {
    method: "POST",
    body: { email, callbackURL: VERIFY_CALLBACK },
  });
}

/** Always "succeeds" for unknown emails too, so nobody can probe which emails have accounts. */
export function requestPasswordReset(email: string) {
  return request<unknown>(`${AUTH}/request-password-reset`, {
    method: "POST",
    body: { email, redirectTo: RESET_CALLBACK },
  });
}

export function resetPassword(token: string, newPassword: string) {
  return request<unknown>(`${AUTH}/reset-password`, {
    method: "POST",
    body: { token, newPassword },
  });
}

export const getMe = (signal?: AbortSignal) => api<MeData>("/me", { signal });

export const updateSettings = (input: SettingsUpdateInput) =>
  api<UserSettingsData>("/me/settings", { method: "PATCH", body: input });

export const deleteAccount = (input: DeleteAccountInput) =>
  api<undefined>("/me", { method: "DELETE", body: input });

/** Download links (the browser saves the file; the cookie is sent along). */
export const exportUrl = (format: "json" | "csv") => `/api/v1/me/export?format=${format}`;

/** Better Auth: the name is the only profile field a user may change here. */
export function updateName(name: string) {
  return request<unknown>(`${AUTH}/update-user`, { method: "POST", body: { name } });
}

/** Better Auth: needs the current password. Optionally logs out every other device. */
export function changePassword(input: {
  currentPassword: string;
  newPassword: string;
  revokeOtherSessions: boolean;
}) {
  return request<unknown>(`${AUTH}/change-password`, { method: "POST", body: input });
}
