import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { ImportForm } from "./ImportForm";

import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Importer fra Checkin"),
};

export default async function AdminImportPage() {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  const runs = await adminClient
    .from("course_runs")
    .select("id,title")
    .order("start_year")
    .order("title");
  if (runs.error) throw new Error("IMPORT_COURSE_RUNS_QUERY_FAILED");

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">Administrator · import</p>
        <h1>Importer deltakere fra Checkin</h1>
        <p>
          Last opp originaleksporten fra Checkin. Du får se rad for rad hva
          importen gjør før noe lagres.
        </p>
      </header>

      <section className={styles.card}>
        <ImportForm
          courseRuns={(runs.data ?? []) as { id: string; title: string }[]}
        />
      </section>
    </main>
  );
}
