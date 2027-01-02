import { redirect } from "next/navigation";

import { Button } from "@/components/ui/Button";
import { MIN_PASSWORD_LENGTH } from "@/features/access/accounts/password";
import { LOGIN_PATH, mustChangePassword } from "@/features/access/session";
import { signOutAction } from "@/features/access/sign-out";
import { PRIVACY_PATH, hasAcceptedPrivacy } from "@/features/privacy/policy";
import { pageTitle } from "@/lib/brand";
import { isDemoMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { changePasswordAction } from "./actions";
import styles from "../auth.module.css";

export const metadata = {
  title: pageTitle("Bytt passord"),
};

export const dynamic = "force-dynamic";

type ChangePasswordPageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

const messages: Readonly<Record<string, string>> = {
  too_short: `Passordet må ha minst ${MIN_PASSWORD_LENGTH} tegn.`,
  too_long: "Passordet kan ha høyst 72 tegn.",
  mismatch: "De to passordene er ikke like. Skriv dem inn på nytt.",
  privacy:
    "Kryss av for at du har lest personvernerklæringen. Skriv inn passordet på nytt.",
  same_as_current: "Velg et annet passord enn det du har nå.",
  rejected:
    "Passordet ble ikke godtatt. Velg et lengre passord som ikke er lett å gjette.",
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ChangePasswordPage({
  searchParams,
}: ChangePasswordPageProps) {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  const forced = mustChangePassword(user);
  // Demobrukerne er fiktive og har ingenting å lese.
  const askPrivacy = !isDemoMode() && !hasAcceptedPrivacy(user);
  const parameters = await searchParams;
  const error = messages[firstValue(parameters.feil) ?? ""];

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <section className={styles.card}>
        <h1>{forced ? "Lag ditt eget passord" : "Bytt passord"}</h1>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        <form action={changePasswordAction} className={styles.form}>
          <input
            autoComplete="username"
            hidden
            name="username"
            readOnly
            type="email"
            value={user.email ?? ""}
          />
          <div className={styles.field}>
            <label htmlFor="new-password">Nytt passord</label>
            <input
              aria-describedby="new-password-help"
              autoComplete="new-password"
              id="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              name="password"
              required
              type="password"
            />
            <small id="new-password-help">
              Minst {MIN_PASSWORD_LENGTH} tegn.
            </small>
          </div>
          <div className={styles.field}>
            <label htmlFor="confirm-password">Gjenta passordet</label>
            <input
              autoComplete="new-password"
              id="confirm-password"
              minLength={MIN_PASSWORD_LENGTH}
              name="confirmation"
              required
              type="password"
            />
          </div>
          {askPrivacy ? (
            <div className="nivaa-check">
              <input
                className="nivaa-checkbox"
                id="privacy-read"
                name="lest"
                required
                type="checkbox"
              />
              <span>
                <label htmlFor="privacy-read">Jeg har lest</label>{" "}
                {/* Ny fane, så det som er skrevet over ikke forsvinner. */}
                <a href={PRIVACY_PATH} rel="noopener" target="_blank">
                  personvernerklæringen
                </a>
              </span>
            </div>
          ) : null}
          <Button priority="primary" type="submit">
            Lagre
          </Button>
        </form>

        <form action={signOutAction} className={styles.secondaryAction}>
          <button type="submit">Logg ut</button>
        </form>
      </section>
    </main>
  );
}
