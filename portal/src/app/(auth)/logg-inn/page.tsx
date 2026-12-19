import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/Button";
import {
  CHANGE_PASSWORD_PATH,
  homePathForUser,
  mustChangePassword,
} from "@/features/access/session";
import { BRAND_OWNER, BRAND_WORDMARK, pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { signInAction } from "./actions";
import styles from "../auth.module.css";

export const metadata = {
  title: pageTitle("Logg inn"),
};

export const dynamic = "force-dynamic";

type LoginPageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

const messages: Readonly<Record<string, string>> = {
  mangler: "Skriv inn både e-post og passord.",
  "for-mange":
    "For mange forsøk på kort tid. Vent et kvarter og prøv igjen, eller be utdanningsansvarlig om en ny lenke.",
  ugyldig:
    "E-post eller passord er feil. Prøv igjen, eller be utdanningsansvarlig om en ny lenke.",
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();

  if (user) {
    if (mustChangePassword(user)) redirect(CHANGE_PASSWORD_PATH);
    redirect(await homePathForUser(user.id));
  }

  const parameters = await searchParams;
  const error = messages[firstValue(parameters.feil) ?? ""];
  const notice =
    firstValue(parameters.status) === "passord-byttet"
      ? "Passordet er byttet. Logg inn med det nye passordet."
      : null;

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <section className={styles.card}>
        <div className={styles.brand}>
          <Image alt="" height={44} priority src="/ngf-skjold.png" width={38} />
          <span>
            <strong>{BRAND_WORDMARK}</strong>
            <small>{BRAND_OWNER}</small>
          </span>
        </div>
        <h1>Logg inn</h1>
        <p className={styles.lead}>
          Brukernavnet er e-postadressen din. Passordet laget du selv da du fikk
          tilgang.
        </p>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        ) : null}

        <form action={signInAction} className={styles.form}>
          <div className={styles.field}>
            <label htmlFor="login-email">E-post</label>
            <input
              autoComplete="username"
              id="login-email"
              inputMode="email"
              name="email"
              required
              type="email"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="login-password">Passord</label>
            <input
              autoComplete="current-password"
              id="login-password"
              name="password"
              required
              type="password"
            />
          </div>
          <Button priority="primary" type="submit">
            Logg inn
          </Button>
        </form>

        <p className={styles.help}>
          Første gang? Du kan ikke registrere deg selv. Du får en personlig
          lenke fra Norges Golfforbund, og der lager du passordet ditt.
        </p>
        <p className={styles.help}>
          Har du glemt passordet? Ta kontakt med utdanningsansvarlig eller
          kurslæreren din, så får du en ny lenke for å lage passord.
        </p>
        <p className={styles.help}>
          <Link href="/personvern">Slik behandler vi opplysningene dine</Link>
        </p>
      </section>
    </main>
  );
}
