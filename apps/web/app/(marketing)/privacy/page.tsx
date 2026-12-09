import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What AuraFit stores about you, why, and how to export or delete it.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="TODO: set the date when this is finalised">
      <section>
        <h2>What we store</h2>
        <ul>
          <li>
            Your account: name, email address and a hashed password (never the password itself).
          </li>
          <li>What you log: routines, workouts, sets, personal records and body weight.</li>
          <li>Your settings: units, default weight increment, rest time, theme and timezone.</li>
          <li>
            A security log: sign-ins, failed sign-ins, password changes and account deletion, with
            the IP address and browser, so suspicious activity can be spotted.
          </li>
        </ul>
      </section>
      <section>
        <h2>What we don&apos;t do</h2>
        <p>
          TODO: Confirm before launch. AuraFit does not sell your data, show ads, or use third-party
          tracking scripts. Fonts are served from AuraFit itself.
        </p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>
          One HTTP-only cookie keeps you signed in. It can&apos;t be read by scripts on the page.
          TODO: list any other cookies added later (for example analytics).
        </p>
      </section>
      <section>
        <h2>Emails</h2>
        <p>
          We email you only to verify your address and to reset your password. TODO: name the email
          provider used in production.
        </p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>
          You can download all your data (JSON or CSV) and permanently delete your account from your
          profile at any time. Deleting your account removes your workouts, routines, records and
          body weight entries. TODO: describe backups and how long they are kept.
        </p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>TODO: add a contact email address for privacy questions.</p>
      </section>
    </LegalPage>
  );
}
