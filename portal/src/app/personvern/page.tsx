import Link from "next/link";

import { PrivacyPolicy } from "@/features/privacy/PrivacyPolicy";
import { pageTitle } from "@/lib/brand";

import styles from "./personvern.module.css";

export const metadata = {
  title: pageTitle("Personvern"),
};

export default function PrivacyPage() {
  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <article className={styles.card}>
        <h1>Personvern</h1>
        <PrivacyPolicy />
        <p>
          <Link href="/logg-inn">Til innloggingen</Link>
        </p>
      </article>
    </main>
  );
}
