import { E2E_EMAIL, e2eUser } from "./e2e-user";

export default function globalTeardown() {
  e2eUser("delete", E2E_EMAIL);
}
