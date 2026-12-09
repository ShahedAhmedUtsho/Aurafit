import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/safe-next";
import { getSession } from "./session";

/** Login and sign-up are pointless when already signed in. If the API is down, show the form anyway. */
export async function redirectIfSignedIn(next?: string | string[]) {
  let signedIn = false;
  try {
    signedIn = (await getSession()).status === "signed-in";
  } catch {
    signedIn = false;
  }
  if (signedIn) redirect(safeNextPath(typeof next === "string" ? next : undefined));
}
