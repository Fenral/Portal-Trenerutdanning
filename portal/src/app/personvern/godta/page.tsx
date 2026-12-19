import { redirect } from "next/navigation";

import { Button } from "@/components/ui/Button";
import {
  CHANGE_PASSWORD_PATH,
  LOGIN_PATH,
  homePathForUser,
  mustChangePassword,
} from "@/features/access/session";
import { signOutAction } from "@/features/access/sign-out";
import { PrivacyPolicy } from "@/features/privacy/PrivacyPolicy";
import { hasAcceptedPrivacy } from "@/features/privacy/policy";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { acceptPrivacyAction } from "./actions";
import styles from "../personvern.module.css";

export const metadata = {
  title: pageTitle("Godta personvern"),
};

export const dynamic = "force-dynamic";

type AcceptPageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

const messages: Readonly<Record<string, string>> = {
  mangler: "Kryss av for at du har lest og godtar før du går videre.",
  lagring: "Valget kunne ikke lagres. Prøv igjen.",
};

export default async function AcceptPrivacyPage({
  searchParams,
}: AcceptPageProps) {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();

  if (!user) redirect(LOGIN_PATH);
  if (mustChangePassword(user)) redirect(CHANGE_PASSWORD_PATH);
  if (hasAcceptedPrivacy(user)) redirect(await homePathForUser(user.id));

  const parameters = await searchParams;
  const rawError = parameters.feil;
  const error =
    messages[(Array.isArray(rawError) ? rawError[0] : rawError) ?? ""];

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <article className={styles.card}>
        <h1>Før du går videre</h1>
        <PrivacyPolicy />

        <form action={acceptPrivacyAction} className={styles.accept}>
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <label className={styles.check}>
            <input name="godtar" required type="checkbox" />
            Jeg har lest og godtar at opplysningene mine behandles slik det står
            over.
          </label>
          <div className={styles.actions}>
            <Button priority="primary" type="submit">
              Godta og gå videre
            </Button>
          </div>
        </form>
        <form action={signOutAction} className={styles.signOut}>
          <button type="submit">Logg ut</button>
        </form>
      </article>
    </main>
  );
}
