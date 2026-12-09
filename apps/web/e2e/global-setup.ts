import { randomBytes } from "node:crypto";
import { E2E_EMAIL, e2eUser } from "./e2e-user";

/** A fresh verified user with an "E2E Push" routine. The password is random per run. */
export default function globalSetup() {
  const password = randomBytes(18).toString("base64url");
  e2eUser("create", E2E_EMAIL, password);
  // Workers inherit the environment set here.
  process.env.E2E_EMAIL = E2E_EMAIL;
  process.env.E2E_PASSWORD = password;
}
