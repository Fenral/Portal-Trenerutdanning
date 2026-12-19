import Link from "next/link";

import {
  courseHasLearningPath,
  listLearningPathSources,
} from "@/features/courses/copy-learning-path";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadAttendanceGate } from "@/features/attendance/gate-data";
import { sortDemoParticipants } from "@/features/demo/participants";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  reopenEnrollmentAction,
  setUniversityCompletionAction,
  copyLearningPathAction,
} from "./actions";
import { Status, type StatusTone } from "@/components/ui/Status";

import { Button } from "@/components/ui/Button";
import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { countLabel } from "@/lib/plural";

import styles from "./page.module.css";
import { WithdrawParticipant } from "./WithdrawParticipant";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Kursdetaljer"),
};

export const dynamic = "force-dynamic";

/* Kursdetaljens tone-vokabular er eldre enn Status-komponenten. Symbolet
   ligger igjen fordi lister andre steder på siden fortsatt bruker det. */
function statusTone(tone: string): StatusTone {
  if (tone === "success") return "success";
  if (tone === "attention") return "warning";
  return "neutral";
}

const statusSignals: Readonly<
  Record<string, Readonly<{ symbol: string; label: string; tone: string }>>
> = {
  invited: { symbol: "…", label: "Invitert", tone: "neutral" },
  active: { symbol: "●", label: "Aktiv", tone: "neutral" },
  completed: { symbol: "✓", label: "Fullført", tone: "success" },
  withdrawn: { symbol: "⊘", label: "Trukket", tone: "attention" },
};

const notices: Readonly<
  Record<string, Readonly<{ text: string; ok: boolean }>>
> = {
  "university-saved": { text: "Universitetsstatusen er lagret.", ok: true },
  "university-error": {
    text: "Universitetsstatusen kunne ikke lagres.",
    ok: false,
  },
  "lifecycle-withdrawn": {
    text: "Deltakeren er trukket fra kurset. Handlingen kan angres med «Gjenåpne».",
    ok: true,
  },
  "lifecycle-reopened": {
    text: "Deltakeren er gjenåpnet og har tilgang igjen. Frister er uendret.",
    ok: true,
  },
  "lifecycle-reason-required": {
    text: "Skriv en begrunnelse før deltakeren trekkes.",
    ok: false,
  },
  "lifecycle-error": { text: "Statusendringen kunne ikke lagres.", ok: false },
  created: { text: "Kurset er opprettet.", ok: true },
  "created-with-path": {
    text: "Kurset er opprettet med læringsløp. Legg til kurslærere og deltakere under «Deltakere, kurslærere og innlogging».",
    ok: true,
  },
  "path-missing": {
    text: "Kurset er opprettet, men har ikke fått læringsløp. Velg et kurs å kopiere fra under.",
    ok: false,
  },
  "path-copied": { text: "Læringsløpet er kopiert og publisert.", ok: true },
  "path-error": {
    text: "Læringsløpet kunne ikke kopieres. Kurset du kopierer fra må ha et publisert løp.",
    ok: false,
  },
};

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

export default async function AdminCourseDetailPage({
  params,
  searchParams,
}: PageProps) {
  const [{ courseRunId }, query, serverClient] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const course = await admin
    .from("course_runs")
    .select("id,title,template_id,start_year")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) notFound();
  const template = await admin
    .from("course_templates")
    .select("level")
    .eq("id", course.data.template_id)
    .single();
  if (template.error || !template.data) notFound();

  const hasLearningPath = await courseHasLearningPath(admin, courseRunId);
  const learningPathSources = hasLearningPath
    ? []
    : await listLearningPathSources(
        admin,
        course.data.template_id,
        courseRunId,
      );

  const enrollments = await admin
    .from("enrollments")
    .select("id,profile_id,status,status_reason")
    .eq("course_run_id", courseRunId);
  if (enrollments.error) throw new Error(enrollments.error.message);
  const enrollmentRows = enrollments.data ?? [];
  const enrollmentIds = enrollmentRows.map((enrollment) => enrollment.id);
  const profileIds = enrollmentRows.map((enrollment) => enrollment.profile_id);
  const [
    profiles,
    progress,
    attendanceByEnrollment,
    university,
    teachers,
    accounts,
  ] = await Promise.all([
    profileIds.length
      ? admin
          .from("profiles")
          .select("id,display_name,club_name,normalized_email")
          .in("id", profileIds)
      : Promise.resolve({ data: [], error: null }),
    enrollmentIds.length
      ? admin
          .from("enrollment_progress")
          .select("enrollment_id,percentage")
          .in("enrollment_id", enrollmentIds)
      : Promise.resolve({ data: [], error: null }),
    // Samme samlingsutvalg som DB-porten og studentens egen flate.
    loadAttendanceGate(
      admin,
      enrollmentRows.map((enrollment) => ({
        id: enrollment.id,
        courseRunId,
      })),
    ),
    enrollmentIds.length
      ? admin
          .from("university_requirements")
          .select("enrollment_id,completed")
          .in("enrollment_id", enrollmentIds)
      : Promise.resolve({ data: [], error: null }),
    admin
      .from("role_assignments")
      .select("id")
      .eq("course_run_id", courseRunId)
      .in("role", ["course_lead", "course_teacher"])
      .is("revoked_at", null)
      .limit(1),
    profileIds.length
      ? admin
          .from("user_accounts")
          .select("profile_id")
          .in("profile_id", profileIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const result of [profiles, progress, university, teachers, accounts]) {
    if (result.error) throw new Error(result.error.message);
  }

  const profileById = new Map(
    (profiles.data ?? []).map((profile) => [profile.id, profile]),
  );
  const progressByEnrollment = new Map(
    (progress.data ?? []).map((row) => [row.enrollment_id, row.percentage]),
  );
  const universityByEnrollment = new Map(
    (university.data ?? []).map((row) => [row.enrollment_id, row.completed]),
  );
  const participants = sortDemoParticipants(
    enrollmentRows.map((enrollment) => {
      const profile = profileById.get(enrollment.profile_id);
      const attendanceSummary = attendanceByEnrollment.get(enrollment.id);
      return {
        ...enrollment,
        statusReason: enrollment.status_reason,
        name: profile?.display_name ?? "Ukjent deltaker",
        club: profile?.club_name ?? "Ukjent klubb",
        email: profile?.normalized_email ?? "",
        progress: progressByEnrollment.get(enrollment.id) ?? 0,
        attendance: attendanceSummary?.displayPercentage ?? 0,
        universityCompleted: universityByEnrollment.get(enrollment.id) ?? false,
      };
    }),
    (participant) => participant.name,
  );
  const notice = query.notice ? notices[query.notice] : undefined;
  const universityRequired = template.data.level >= 2;

  // Oppsettlista etter at kurset er opprettet: hvert punkt leses av data som
  // allerede finnes, og kortet forsvinner når alt er gjort.
  const activeParticipants = participants.filter(
    (participant) => participant.status !== "withdrawn",
  );
  const profilesWithLogin = new Set(
    (accounts.data ?? []).map((account) => account.profile_id),
  );
  const setupSteps = [
    {
      label: "Kurslærer tildelt",
      done: (teachers.data ?? []).length > 0,
      href: "/admin/access",
      action: "Tildel kurslærer",
    },
    {
      label: "Deltakere lagt inn",
      done: activeParticipants.length > 0,
      href: "/admin/import",
      action: "Importer deltakere",
    },
    {
      label: "Innlogging sendt",
      done:
        activeParticipants.length > 0 &&
        activeParticipants.every((participant) =>
          profilesWithLogin.has(participant.profile_id),
        ),
      href: `/admin/brukere?kurs=${courseRunId}`,
      action: "Lag innlogging",
    },
  ];

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href="/admin/courses">
        ← Kursgjennomføringer
      </Link>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Kull {course.data.start_year}</p>
          <h1>{course.data.title}</h1>
          <p>Progresjon, oppmøte og manuelt kontrollert universitetskrav.</p>
          <p>
            <Link href={`/admin/courses/${courseRunId}/tavle`}>
              Tavle for kurset
            </Link>
            {" · "}
            <Link href={`/admin/brukere?kurs=${courseRunId}`}>
              Deltakere, kurslærere og innlogging
            </Link>
          </p>
        </div>
        <strong>
          {countLabel(
            participants.filter((p) => p.status !== "withdrawn").length,
            "deltaker",
            "deltakere",
          )}
          {participants.some((p) => p.status === "withdrawn")
            ? ` · ${participants.filter((p) => p.status === "withdrawn").length} trukket`
            : ""}
        </strong>
      </header>

      {notice ? (
        <p className={styles.notice} role={notice.ok ? "status" : "alert"}>
          {notice.text}
        </p>
      ) : null}
      {notice ? <ConsumeNotice /> : null}

      {hasLearningPath ? null : (
        <section aria-labelledby="path-title" className={styles.pathCard}>
          <h2 id="path-title">Kurset mangler læringsløp</h2>
          {learningPathSources.length === 0 ? (
            <p>
              Ingen andre kurs på samme trinn har et publisert læringsløp å
              kopiere fra. Deltakerne ser ikke pensum før kurset har et løp.
            </p>
          ) : (
            <form action={copyLearningPathAction} className={styles.pathForm}>
              <input name="courseRunId" type="hidden" value={courseRunId} />
              <label htmlFor="path-source">Kopier læringsløpet fra</label>
              <select id="path-source" name="sourceCourseRunId" required>
                {learningPathSources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.title}
                  </option>
                ))}
              </select>
              <Button priority="primary" type="submit">
                Kopier læringsløp
              </Button>
            </form>
          )}
        </section>
      )}

      {setupSteps.every((step) => step.done) ? null : (
        <section aria-labelledby="setup-title" className={styles.setupCard}>
          <h2 id="setup-title">Gjør kurset klart</h2>
          <ul className={styles.setupList}>
            {setupSteps.map((step) => (
              <li data-done={step.done} key={step.label}>
                <span aria-hidden="true" className={styles.setupMark}>
                  {step.done ? (
                    <svg viewBox="0 0 16 16">
                      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                    </svg>
                  ) : null}
                </span>
                <span>
                  {step.label}
                  <span className="nivaa-sr-only">
                    {step.done ? " (gjort)" : " (ikke gjort)"}
                  </span>
                </span>
                {step.done ? null : <Link href={step.href}>{step.action}</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {participants.length === 0 ? (
        <p className={styles.empty}>
          Ingen deltakere er lagt inn ennå.{" "}
          <Link href="/admin/import">Importer deltakere</Link>
        </p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="nivaa-sr-only">Deltakere i kullet</caption>
            <thead>
              <tr>
                <th scope="col">Deltaker</th>
                <th className={styles.numeric} scope="col">
                  Progresjon
                </th>
                <th className={styles.numeric} scope="col">
                  Oppmøte
                </th>
                <th scope="col">Status</th>
                {universityRequired ? <th scope="col">Universitet</th> : null}
                <th scope="col">
                  <span className="nivaa-sr-only">Handlinger</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {participants.map((participant) => {
                const signal =
                  statusSignals[participant.status] ?? statusSignals.active;
                const withdrawn = participant.status === "withdrawn";
                return (
                  <tr key={participant.id}>
                    <th scope="row">
                      {participant.name}
                      <small>
                        {participant.club}
                        {participant.email ? ` · ${participant.email}` : ""}
                      </small>
                    </th>
                    <td className={styles.numeric}>{participant.progress} %</td>
                    <td className={styles.numeric}>
                      {participant.attendance} %
                    </td>
                    <td>
                      <Status tone={statusTone(signal.tone)}>
                        {signal.label}
                      </Status>
                      {withdrawn && participant.statusReason ? (
                        <small>Begrunnelse: {participant.statusReason}</small>
                      ) : null}
                    </td>
                    {universityRequired ? (
                      <td>
                        {withdrawn ? null : (
                          <form
                            action={setUniversityCompletionAction}
                            className={styles.universityForm}
                          >
                            <input
                              name="courseRunId"
                              type="hidden"
                              value={courseRunId}
                            />
                            <input
                              name="enrollmentId"
                              type="hidden"
                              value={participant.id}
                            />
                            <label>
                              <input
                                defaultChecked={participant.universityCompleted}
                                name="completed"
                                type="checkbox"
                              />
                              <span>
                                <span className="nivaa-sr-only">
                                  Universitet{" "}
                                </span>
                                Fullført
                                <span className="nivaa-sr-only">
                                  {" "}
                                  for {participant.name}
                                </span>
                              </span>
                            </label>
                            <Button className={styles.rowAction} type="submit">
                              Lagre
                              <span className="nivaa-sr-only">
                                {" "}
                                universitetsstatus for {participant.name}
                              </span>
                            </Button>
                          </form>
                        )}
                      </td>
                    ) : null}
                    <td className={styles.rowActions}>
                      {participant.status === "active" ? (
                        <WithdrawParticipant
                          courseRunId={courseRunId}
                          enrollmentId={participant.id}
                          name={participant.name}
                        />
                      ) : null}
                      {withdrawn ? (
                        <form action={reopenEnrollmentAction}>
                          <input
                            name="courseRunId"
                            type="hidden"
                            value={courseRunId}
                          />
                          <input
                            name="enrollmentId"
                            type="hidden"
                            value={participant.id}
                          />
                          <Button className={styles.rowAction} type="submit">
                            Gjenåpne
                            <span className="nivaa-sr-only">
                              {" "}
                              {participant.name}
                            </span>
                          </Button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
