import type { DeleteAccountInput } from "@aurafit/shared";
import type { RequestHandler } from "express";
import { auth } from "../lib/auth.js";
import { getAuthUser } from "../middleware/auth.js";
import { deleteAccount, getMe } from "../services/me.service.js";
import { sendSuccess } from "../utils/response.js";

export const getMeHandler: RequestHandler = async (req, res) => {
  const data = await getMe(getAuthUser(req).id);
  sendSuccess(res, { data });
};

export const deleteMeHandler: RequestHandler = async (req, res) => {
  const { password } = req.body as DeleteAccountInput;
  await deleteAccount(getAuthUser(req).id, password, {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  });

  // The sessions are gone with the user; also clear the browser's auth cookies.
  const { authCookies } = await auth.$context;
  for (const cookie of [
    authCookies.sessionToken,
    authCookies.sessionData,
    authCookies.dontRememberToken,
  ]) {
    const { path, domain, secure, httpOnly, sameSite } = cookie.attributes;
    res.clearCookie(cookie.name, {
      path,
      domain,
      secure,
      httpOnly,
      sameSite: sameSite?.toLowerCase() as "lax" | "strict" | "none" | undefined,
    });
  }
  sendSuccess(res, { message: "Your account and all your data have been deleted" });
};
