import type { DeleteAccountInput, ExportQuery, SettingsUpdateInput } from "@aurafit/shared";
import type { RequestHandler } from "express";
import { auth } from "../lib/auth.js";
import { getAuthUser } from "../middleware/auth.js";
import { exportFileName, exportJson, exportSetsCsv } from "../services/export.service.js";
import { deleteAccount, getMe, updateSettings } from "../services/me.service.js";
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

export const updateSettingsHandler: RequestHandler = async (req, res) => {
  const input = req.body as SettingsUpdateInput;
  sendSuccess(res, { data: await updateSettings(getAuthUser(req).id, input) });
};

/** A file download, not the usual { success, data } body. */
export const exportHandler: RequestHandler = async (req, res) => {
  const userId = getAuthUser(req).id;
  const { format } = req.query as unknown as ExportQuery;
  res.set("Cache-Control", "no-store");
  if (format === "csv") {
    const csv = await exportSetsCsv(userId);
    res.attachment(await exportFileName(userId, "csv"));
    res.type("text/csv; charset=utf-8").send(csv);
    return;
  }
  const data = await exportJson(userId);
  res.attachment(await exportFileName(userId, "json"));
  res.type("application/json; charset=utf-8").send(JSON.stringify(data, null, 2));
};
