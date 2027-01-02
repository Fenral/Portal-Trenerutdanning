import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/Button";
import { RESET_LINK_HOURS } from "@/features/access/accounts/forgot-password";
import { isLoginMailConfigured } from "@/features/access/accounts/login-mail";
import { LOGIN_PATH } from "@/features/access/session";
import { BRAND_OWNER, BRAND_WORDMARK, pageTitle } from "@/lib/brand";

import { requestPasswordResetAction } from "./actions";
import styles from "../auth.module.css";

export const metadata = {
  title: pageTitle("Glemt passord"),
};

export const dynamic = "force-dynamic";

type ForgotPasswordPageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

const messages: Readonly<Record<string, string>> = {
  mangler: "Skriv inn e-postadressen din.",
  "for-mange": "For mange forsøk på kort tid. Vent et kvarter og prøv igjen.",
};

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const parameters = await searchParams;
  const error = messages[firstValue(parameters.feil)];
  const sent = firstValue(parameters.status) === "sendt";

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
        <h1>Glemt passord</h1>

        {!isLoginMailConfigured() ? (
          <p className={styles.lead}>
            Be utdanningsansvarlig om en personlig lenke. Der lager du et nytt
            passord.
          </p>
        ) : sent ? (
          <p className={styles.notice} role="status">
            Har adressen en bruker, sender vi en lenke som virker i{" "}
            {RESET_LINK_HOURS} timer. Sjekk søppelposten. Kommer den ikke, ber
            du utdanningsansvarlig om en personlig lenke.
          </p>
        ) : (
          <>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <form action={requestPasswordResetAction} className={styles.form}>
              <div className={styles.field}>
                <label htmlFor="forgot-email">E-post</label>
                <input
                  autoComplete="username"
                  id="forgot-email"
                  inputMode="email"
                  name="email"
                  required
                  type="email"
                />
              </div>
              <Button priority="primary" type="submit">
                Send lenke
              </Button>
            </form>
          </>
        )}
        <p className={styles.help}>
          <Link href={LOGIN_PATH}>Logg inn</Link>
        </p>
      </section>
    </main>
  );
}
