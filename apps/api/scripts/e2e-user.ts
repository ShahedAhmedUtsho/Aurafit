/**
 * Creates or removes the throwaway login used by the Playwright tests.
 *
 *   tsx --env-file-if-exists=.env scripts/e2e-user.ts create <email> <password>
 *   tsx --env-file-if-exists=.env scripts/e2e-user.ts delete <email>
 *
 * The user is marked verified directly (like the seed's demo user), so the test
 * does not need to read an email. Only e2e-*@example.com addresses are accepted,
 * so this can never touch a real account, and it refuses to run in production.
 */
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../src/lib/prisma.js";

const [command, email, password] = process.argv.slice(2);

if (process.env.NODE_ENV === "production") throw new Error("Refusing to run in production.");
if (!email || !/^e2e-[\w.-]+@example\.com$/.test(email)) {
  throw new Error("Use an e2e-…@example.com address.");
}

async function create(email: string, password: string) {
  await prisma.user.deleteMany({ where: { email } }); // leftovers from an aborted run
  const user = await prisma.user.create({
    data: {
      email,
      name: "E2E Lifter",
      emailVerified: true,
      settings: { create: {} },
      accounts: {
        create: {
          providerId: "credential",
          accountId: email,
          password: await hashPassword(password),
        },
      },
    },
  });
  // Fix the account id to the user id, as Better Auth stores it.
  await prisma.account.updateMany({ where: { userId: user.id }, data: { accountId: user.id } });

  const names = ["Barbell Bench Press", "Overhead Press"];
  const exercises = await prisma.exercise.findMany({
    where: { name: { in: names }, ownerId: null },
    select: { id: true, name: true },
  });
  if (exercises.length !== names.length) {
    throw new Error("Shared exercises are missing. Run npm run db:seed first.");
  }
  await prisma.routine.create({
    data: {
      userId: user.id,
      name: "E2E Push",
      position: 0,
      exercises: {
        create: names.map((name, position) => ({
          exerciseId: exercises.find((e) => e.name === name)!.id,
          position,
          targetSets: 3,
          repMin: 8,
          repMax: 12,
          incrementKg: 2.5,
          restSeconds: 90,
        })),
      },
    },
  });
}

try {
  if (command === "create") {
    if (!password) throw new Error("Missing password.");
    await create(email, password);
  } else if (command === "delete") {
    await prisma.user.deleteMany({ where: { email } });
  } else {
    throw new Error(`Unknown command "${command}". Use create or delete.`);
  }
} finally {
  await prisma.$disconnect();
}
