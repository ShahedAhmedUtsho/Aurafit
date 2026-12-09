import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms for using AuraFit.",
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="TODO: set the date when this is finalised">
      <section>
        <h2>Using AuraFit</h2>
        <p>
          AuraFit is a free tool for logging your own training. You need an account with a verified
          email address. Keep your password to yourself; you are responsible for what happens in
          your account. TODO: minimum age.
        </p>
      </section>
      <section>
        <h2>Not medical advice</h2>
        <p>
          Suggestions are based on simple rules applied to the numbers you log. They are not medical
          or professional coaching advice. Lift with good form, warm up, and stop if something
          hurts. If you have an injury or a health condition, talk to a doctor or physiotherapist
          first.
        </p>
      </section>
      <section>
        <h2>Acceptable use</h2>
        <ul>
          <li>Don&apos;t try to access other people&apos;s accounts or data.</li>
          <li>Don&apos;t overload or attack the service.</li>
          <li>Don&apos;t put offensive or illegal content in names or notes.</li>
        </ul>
      </section>
      <section>
        <h2>Your data</h2>
        <p>
          What you log belongs to you. You can export it or delete your account at any time. See the
          privacy policy.
        </p>
      </section>
      <section>
        <h2>Changes and availability</h2>
        <p>
          TODO: describe how users are told about changes to these terms, that the service is
          provided as-is, and the governing law.
        </p>
      </section>
    </LegalPage>
  );
}
