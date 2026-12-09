import { execFileSync } from "node:child_process";
import path from "node:path";

const apiDir = path.resolve(import.meta.dirname, "../../api");

/** Runs the API's e2e-user script (it talks to the database directly). */
export function e2eUser(...args: string[]) {
  execFileSync("npx", ["tsx", "--env-file-if-exists=.env", "scripts/e2e-user.ts", ...args], {
    cwd: apiDir,
    stdio: ["ignore", "ignore", "inherit"],
  });
}

export const E2E_EMAIL = "e2e-workout@example.com";
