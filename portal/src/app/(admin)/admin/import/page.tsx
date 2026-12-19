import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadLeadOptions } from "@/features/courses/lead-options";
import { loadLocationRegister } from "@/features/locations/register";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { ImportForm } from "./ImportForm";

import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Importer fra Checkin"),
};

type RunOption = { id: string; title: string; arrangement_id?: string | null };

export default async function AdminImportPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ kurs?: string }> }>) {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  const [withArrangement, leads, register, query] = await Promise.all([
    adminClient
      .from("course_runs")
      .select("id,title,arrangement_id")
      .order("start_year")
      .order("title"),
    loadLeadOptions(adminClient),
    loadLocationRegister(adminClient),
    searchParams,
  ]);
  // Uten arrangements-kolonnen (migreringen ikke kjørt) holder id og tittel.
  const runs = withArrangement.error
    ? await adminClient
        .from("course_runs")
        .select("id,title")
        .order("start_year")
        .order("title")
    : withArrangement;
  if (runs.error) throw new Error("IMPORT_COURSE_RUNS_QUERY_FAILED");
  const courseRuns = ((runs.data ?? []) as RunOption[]).map((run) => ({
    id: run.id,
    title: run.title,
    arrangementId: run.arrangement_id ?? null,
  }));

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">Administrator · import</p>
        <h1>Importer deltakere fra Checkin</h1>
        <p>
          Last opp originaleksporten fra Checkin, til et kurs som finnes eller
          et nytt kurs. Du får se rad for rad hva importen gjør før noe lagres.
        </p>
      </header>

      <section className={styles.card}>
        <ImportForm
          courseRuns={courseRuns}
          currentYear={new Date().getFullYear()}
          initialCourseRunId={
            courseRuns.some((run) => run.id === query.kurs)
              ? (query.kurs ?? "")
              : ""
          }
          leads={leads}
          locations={register.map((place) => ({
            name: place.name,
            address: place.address,
          }))}
        />
      </section>
    </main>
  );
}
