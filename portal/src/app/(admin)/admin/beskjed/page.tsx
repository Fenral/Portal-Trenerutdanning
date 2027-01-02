import { Notice } from "@/components/ui/Notice";
import { notFound } from "next/navigation";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { isAdministrator } from "@/features/access/require-administrator";
import { osloToday } from "@/features/announcements/announcements";
import {
  loadCoursePortfolio,
  loadParticipantCounts,
} from "@/features/courses/portfolio";
import {
  courseStatisticsLabel,
  levelName,
  statisticsLevels,
} from "@/features/reporting/t1-statistics";
import { pageTitle } from "@/lib/brand";
import { countLabel } from "@/lib/plural";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { BroadcastForm, type BroadcastGroup } from "./BroadcastForm";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Send beskjed"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  searchParams: Promise<{ sendt?: string; epost?: string; kurs?: string }>;
}>;

/** Én beskjed til flere kurs. Den legges på tavla til hvert av dem. */
export default async function AdminBroadcastPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const [portfolio, counts, dates, profile] = await Promise.all([
    loadCoursePortfolio(admin),
    loadParticipantCounts(admin),
    admin.from("course_runs").select("id,ends_on"),
    client.rpc("current_profile"),
  ]);
  if (dates.error) throw new Error("BROADCAST_COURSES_QUERY_FAILED");

  const today = osloToday(new Date());
  const ended = new Set(
    (dates.data ?? [])
      .filter((run) => (run.ends_on as string) < today)
      .map((run) => run.id as string),
  );
  const groupOf = (
    id: string,
    title: string,
    folded: boolean,
    runs: typeof portfolio,
  ): BroadcastGroup => ({
    id,
    title,
    folded,
    courses: [...runs]
      .sort((left, right) => right.startYear - left.startYear)
      .map((run) => ({
        id: run.id,
        label: folded
          ? `${levelName(run.templateCode)} · ${courseStatisticsLabel(run, true)}`
          : courseStatisticsLabel(run, true),
        count: countLabel(counts.get(run.id) ?? 0, "deltaker", "deltakere"),
      })),
  });
  const groups = [
    ...statisticsLevels.map((level) =>
      groupOf(
        level,
        levelName(level),
        false,
        portfolio.filter(
          (run) => run.templateCode === level && !ended.has(run.id),
        ),
      ),
    ),
    groupOf(
      "ended",
      "Avsluttede kurs",
      true,
      portfolio.filter((run) => ended.has(run.id)),
    ),
  ].filter((group) => group.courses.length > 0);

  const contactInfo = [
    (profile.data as ReadonlyArray<{ display_name: string }> | null)?.[0]
      ?.display_name,
    user.email,
  ]
    .filter(Boolean)
    .join(", ");
  const sent = Number(query.sendt);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <h1>Send beskjed</h1>
      {Number.isInteger(sent) && sent > 0 ? (
        <>
          <Notice tone="success">
            Beskjeden er lagt på tavla til {sent} kurs
            {query.epost ? " og sendes på e-post" : ""}.
          </Notice>
          <ConsumeNotice />
        </>
      ) : null}
      {groups.length === 0 ? (
        <p>Ingen kurs ennå.</p>
      ) : (
        <BroadcastForm
          contactInfo={contactInfo}
          groups={groups}
          initialCourseRunId={
            portfolio.some((run) => run.id === query.kurs)
              ? (query.kurs ?? null)
              : null
          }
        />
      )}
    </main>
  );
}
