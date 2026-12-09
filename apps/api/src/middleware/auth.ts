import type { UserRole } from "@aurafit/shared";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, RequestHandler } from "express";
import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import type { AuthUser } from "../types/express.js";
import { AppError } from "../utils/AppError.js";

/**
 * Requires a valid session cookie. Loads the user (role, status) fresh from the
 * database on every request and rejects suspended accounts.
 */
export const requireAuth: RequestHandler = async (req, res, next) => {
  const { headers, response: session } = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
    returnHeaders: true,
  });
  // Forward a refreshed session cookie, if Better Auth issued one.
  const setCookie = headers.getSetCookie();
  if (setCookie.length > 0) res.append("Set-Cookie", setCookie);

  if (!session) throw AppError.unauthorized();

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, status: true },
  });
  if (!user) throw AppError.unauthorized();
  if (user.status === "SUSPENDED") throw AppError.forbidden("Your account is suspended");

  req.user = user;
  next();
};

/** Use after requireAuth. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    const user = req.user;
    if (!user) throw AppError.unauthorized();
    if (!roles.includes(user.role)) throw AppError.forbidden();
    next();
  };
}

/** For handlers behind requireAuth: the authenticated user, typed as non-optional. */
export function getAuthUser(req: Request): AuthUser {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}
