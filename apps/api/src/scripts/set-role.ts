/**
 * Make an existing account an admin, or a normal user again.
 *
 *   Development:  npm run user:role -- you@example.com ADMIN
 *   Production:   node dist/src/scripts/set-role.js you@example.com ADMIN
 *
 * Roles are never set through the API (sign-up and update-user cannot change
 * them), so this is how the first admin is made. The account must exist and have
 * a verified email. The change is written to the security log as ROLE_CHANGED.
 */
import { USER_ROLES, type UserRole } from "@aurafit/shared";
import { prisma } from "../lib/prisma.js";

async function main(): Promise<number> {
  const [rawEmail, rawRole] = process.argv.slice(2);
  const role = rawRole?.toUpperCase() as UserRole | undefined;
  if (!rawEmail || !role || !USER_ROLES.includes(role)) {
    console.error("Usage: npm run user:role -- <email> <ADMIN|USER>");
    return 1;
  }
  const email = rawEmail.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true, emailVerified: true, status: true },
  });
  if (!user) {
    console.error(`No account with the email ${email}. Sign up in the app first.`);
    return 1;
  }
  if (role === "ADMIN" && !user.emailVerified) {
    console.error(`${email} has not verified its email yet. Verify it, then run this again.`);
    return 1;
  }
  if (role === "ADMIN" && user.status === "SUSPENDED") {
    console.error(`${email} is suspended. Reactivate it first.`);
    return 1;
  }
  if (user.role === role) {
    console.log(`${email} is already ${role}. Nothing changed.`);
    return 0;
  }
  if (role === "USER") {
    const admins = await prisma.user.count({ where: { role: "ADMIN" } });
    if (admins <= 1) {
      console.error("This is the last admin account. Make another admin first.");
      return 1;
    }
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { role } }),
    prisma.securityEvent.create({ data: { type: "ROLE_CHANGED", userId: user.id } }),
  ]);
  console.log(`${email} is now ${role}.`);
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error("Changing the role failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
