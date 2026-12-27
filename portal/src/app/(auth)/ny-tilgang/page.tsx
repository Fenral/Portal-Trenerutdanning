import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/Button";
import { FORGOT_PASSWORD_PATH } from "@/features/access/accounts/forgot-password";
import {
  inspectLoginLink,
  type LoginLinkState,
} from "@/features/access/accounts/login-link";
import { LOGIN_PATH } from "@/features/access/session";
import {
  BRAND_NAME,
  BRAND_OWNER,
  BRAND_WORDMARK,
  pageTitle,
} from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { redeemLoginLinkAction } from "./actions";
import styles from "../auth.module.css";

export const metadata = {
  title: pageTitle("Lag passord"),
  // Lenken er personlig: den skal ikke indekseres eller lekke som henviser.
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export const dynamic = "force-dynamic";

type LoginLinkPageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

const problems: Readonly<Record<Exclude<LoginLinkState, "valid">, string>> = {
  used: "Denne lenken er allerede brukt. Har du laget passord, logger du inn med e-posten og passordet ditt.",
  expired: "Lenken har gått ut på dato. Be om en ny under.",
  invalid:
    "Lenken er ikke gyldig. Sjekk at du har åpnet hele lenken, eller be om en ny.",
};

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function LoginLinkPage({
  searchParams,
}: LoginLinkPageProps) {
  const parameters = await searchParams;
  const token = firstValue(parameters.kode);
  const status = firstValue(parameters.status);

  const state: LoginLinkState =
    status === "used" || status === "expired" || status === "invalid"
      ? status
      : await inspectLoginLink(createSupabaseAdminClient(), token);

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

        {state === "valid" ? (
          <>
            <h1>Velkommen til {BRAND_NAME}</h1>
            <p className={styles.lead}>Lenken virker bare én gang.</p>
            {/* Et skjema, ikke en automatisk videresending: e-postfiltre som
                forhåndsåpner lenker skal ikke kunne bruke den opp. */}
            <form action={redeemLoginLinkAction} className={styles.form}>
              <input name="kode" type="hidden" value={token} />
              <Button priority="primary" type="submit">
                Lag passord
              </Button>
            </form>
          </>
        ) : (
          <>
            <h1>Lenken kan ikke brukes</h1>
            <p className={styles.error} role="alert">
              {problems[state]}
            </p>
            <p className={styles.help}>
              <Link href={LOGIN_PATH}>Logg inn</Link>
              {" · "}
              <Link href={FORGOT_PASSWORD_PATH}>Få ny lenke</Link>
            </p>
          </>
        )}
      </section>
    </main>
  );
}
