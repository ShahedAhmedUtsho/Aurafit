import type { UserRole, UserStatus } from "@aurafit/shared";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}

declare module "express-serve-static-core" {
  interface Request {
    /** Set by requireAuth: always loaded from the database, never from client input. */
    user?: AuthUser;
  }
}
