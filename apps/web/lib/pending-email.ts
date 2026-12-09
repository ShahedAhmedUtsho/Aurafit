/**
 * The email just used to sign up, so /verify-email can offer "send again"
 * without putting the address in the URL (and browser history).
 */
const KEY = "aurafit.pending-email";

export function rememberPendingEmail(email: string) {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // Private mode or storage disabled: the page falls back to asking for the email.
  }
}

export function readPendingEmail(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}
