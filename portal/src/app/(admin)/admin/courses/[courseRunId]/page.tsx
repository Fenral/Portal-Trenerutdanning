import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import {
  courseHasLearningPath,
  listLearningPathSources,
} from "@/features/courses/copy-learning-path";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  loadCourseOnboarding,
  signInLabel,
  type Onboarding,
} from "@/features/notifications/undelivered";
import { loadAttendanceGate } from "@/features/attendance/gate-data";
import { sortDemoParticipants } from "@/features/demo/participants";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  moveEnrollmentAction,
  reopenEnrollmentAction,
  withdrawEnrollmentAction,
  copyLearningPathAction,
} from "./actions";
import { Status, type StatusTone } from "@/components/ui/Status";

import { Button } from "@/components/ui/Button";
import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import styles from "./page.module.css";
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

const movedSignal = { symbol: "→", label: "Flyttet", tone: "neutral" };

const notices: Readonly<
  Record<string, Readonly<{ text: string; ok: boolean }>>
> = {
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
  moved: {
    text: "Deltakeren er flyttet, og alt arbeidet følger med.",
    ok: true,
  },
  "move-already-there": {
    text: "Deltakeren står allerede på det kurset. Ingenting er endret.",
    ok: false,
  },
  "move-path-mismatch": {
    text: "Læringsløpet på det nye kurset mangler noe deltakeren har gjort. Ingenting er flyttet, så ikke noe arbeid går tapt.",
    ok: false,
  },
  "move-error": { text: "Deltakeren kunne ikke flyttes.", ok: false },
  "lifecycle-error": { text: "Statusendringen kunne ikke lagres.", ok: false },
  created: { text: "Kurset er opprettet.", ok: true },
  "created-with-path": {
    text: "Kurset er opprettet med læringsløp. Legg til kurslærere og deltakere under «Gjør kurset klart».",
    ok: true,
  },
  "teachers-missing": {
    text: "Kurset er opprettet, men kurslærerne fikk ikke tilgang. Tildel dem under «Gjør kurset klart».",
    ok: false,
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

const sessionDate = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

/** Bare det noen må se på: ikke kommet fram, aldri inne, eller flyttet hit. */
function ParticipantSignals({
  movedFrom,
  onboarding,
}: Readonly<{ movedFrom: string | null; onboarding?: Onboarding }>) {
  const undelivered = ["failed", "bounced", "expired"].includes(
    onboarding?.welcome?.outcome ?? "",
  );
  const notes = [
    movedFrom,
    onboarding && !onboarding.lastSignInAt ? signInLabel(null) : null,
  ].filter(Boolean);
  return (
    <>
      {undelivered ? (
        <Status tone="error">E-posten kom ikke fram</Status>
      ) : null}
      {notes.length > 0 ? <small>{notes.join(" · ")}</small> : null}
    </>
  );
}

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
    .select("id,title,template_id,start_year,location_name")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) notFound();
  // Arrangements-ID-en hentes for seg: kolonnen finnes ikke før migreringen
  // er kjørt, og da skal siden virke som før.
  const arrangement = await admin
    .from("course_runs")
    .select("arrangement_id")
    .eq("id", courseRunId)
    .maybeSingle();
  const arrangementId = arrangement.error
    ? null
    : ((arrangement.data?.arrangement_id as string | null | undefined) ?? null);
  const sessions = await admin
    .from("course_sessions")
    .select("id,title,starts_at,ends_at")
    .eq("course_run_id", courseRunId)
    .order("starts_at");
  if (sessions.error) throw new Error(sessions.error.message);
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

  // Flytting krever samme nivå. Avsluttede kurs er med, så en feil kan angres.
  const moveTargets = await admin
    .from("course_runs")
    .select("id,title,start_year")
    .eq("template_id", course.data.template_id)
    .neq("id", courseRunId)
    .order("starts_on", { ascending: false });
  if (moveTargets.error) throw new Error(moveTargets.error.message);

  const enrollments = await admin
    .from("enrollments")
    .select("id,profile_id,status,status_reason,moved_to_course_run_id")
    .eq("course_run_id", courseRunId);
  if (enrollments.error) throw new Error(enrollments.error.message);
  const enrollmentRows = enrollments.data ?? [];
  const enrollmentIds = enrollmentRows.map((enrollment) => enrollment.id);
  const profileIds = enrollmentRows.map((enrollment) => enrollment.profile_id);
  const [
    onboarding,
    profiles,
    progress,
    attendanceByEnrollment,
    teachers,
    accounts,
  ] = await Promise.all([
    loadCourseOnboarding(serverClient, courseRunId),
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
  for (const result of [profiles, progress, teachers, accounts]) {
    if (result.error) throw new Error(result.error.message);
  }

  const profileById = new Map(
    (profiles.data ?? []).map((profile) => [profile.id, profile]),
  );
  const progressByEnrollment = new Map(
    (progress.data ?? []).map((row) => [row.enrollment_id, row.percentage]),
  );
  const participants = sortDemoParticipants(
    enrollmentRows.map((enrollment) => {
      const profile = profileById.get(enrollment.profile_id);
      const attendanceSummary = attendanceByEnrollment.get(enrollment.id);
      return {
        ...enrollment,
        statusReason: enrollment.status_reason,
        moved: enrollment.moved_to_course_run_id !== null,
        name: profile?.display_name ?? "Ukjent deltaker",
        club: profile?.club_name ?? "Ukjent klubb",
        email: profile?.normalized_email ?? "",
        progress: progressByEnrollment.get(enrollment.id) ?? 0,
        attendance: attendanceSummary?.displayPercentage ?? 0,
      };
    }),
    (participant) => participant.name,
  );
  const notice = query.notice ? notices[query.notice] : undefined;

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
      label: "Kurslærer",
      done: (teachers.data ?? []).length > 0,
      href: `/admin/access?kurs=${courseRunId}#grant-title`,
      action: "Tildel",
    },
    {
      label: "Deltakere",
      done: activeParticipants.length > 0,
      href: `/admin/import?kurs=${courseRunId}`,
      action: "Importer",
    },
    {
      label: "Innlogging",
      done:
        activeParticipants.length > 0 &&
        activeParticipants.every((participant) =>
          profilesWithLogin.has(participant.profile_id),
        ),
      href: `/admin/brukere?kurs=${courseRunId}`,
      action: "Lag",
    },
  ];

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href="/admin/courses">
        <BackIcon />
        Kurs
      </Link>
      <header className={styles.hero}>
        <div>
          <h1>{course.data.title}</h1>
        </div>
        <nav aria-label="Kurset" className={styles.actions}>
          <Link
            className="nivaa-button nivaa-button--secondary"
            href={`/admin/courses/${courseRunId}/samlinger`}
          >
            Samlinger
          </Link>
          <Link
            className="nivaa-button nivaa-button--secondary"
            href={`/admin/courses/${courseRunId}/frister`}
          >
            Frister
          </Link>
          <Link
            className="nivaa-button nivaa-button--secondary"
            href={`/admin/courses/${courseRunId}/eksamen`}
          >
            Eksamen
          </Link>
          <Link
            className="nivaa-button nivaa-button--secondary"
            href={`/admin/courses/${courseRunId}/tavle`}
          >
            Tavle
          </Link>
          <Link
            className="nivaa-button nivaa-button--secondary"
            href={`/admin/brukere?kurs=${courseRunId}`}
          >
            Brukere
          </Link>
          <Link
            className="nivaa-button nivaa-button--secondary"
            href={`/admin/reports/kurs/${courseRunId}`}
          >
            Rapport
          </Link>
          <Link
            aria-label="Dupliser som neste sesong"
            className="nivaa-button nivaa-button--secondary"
            href={`/admin/courses/new?fra=${courseRunId}`}
          >
            Dupliser
          </Link>
        </nav>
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
              Deltakerne ser ikke pensum ennå. Det finnes ikke noe løp å
              kopiere.
            </p>
          ) : (
            <form action={copyLearningPathAction} className={styles.pathForm}>
              <input name="courseRunId" type="hidden" value={courseRunId} />
              <label htmlFor="path-source">Kopier fra</label>
              <select id="path-source" name="sourceCourseRunId" required>
                {learningPathSources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.title}
                  </option>
                ))}
              </select>
              <Button priority="primary" type="submit">
                Kopier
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
                {step.done ? null : (
                  <Link href={step.href}>
                    {step.action}
                    <span className="nivaa-sr-only">
                      {" "}
                      {step.label.toLowerCase()}
                    </span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Deltakere i kullet" className={styles.participants}>
        <div aria-hidden="true" className={styles.listHead}>
          <span>Deltaker</span>
          <span>Progresjon</span>
          <span>Oppmøte</span>
          <span>Status</span>
          <span />
        </div>
        {participants.map((participant) => {
          const signal = participant.moved
            ? movedSignal
            : (statusSignals[participant.status] ?? statusSignals.active);
          return (
            <article
              className={styles.participant}
              data-status={participant.status}
              id={`deltaker-${participant.id}`}
              key={participant.id}
            >
              <div className={styles.identity}>
                {participant.status === "active" ||
                participant.status === "completed" ? (
                  <Link
                    href={`/admin/courses/${courseRunId}/deltaker/${participant.id}`}
                  >
                    <strong>{participant.name}</strong>
                  </Link>
                ) : (
                  <strong>{participant.name}</strong>
                )}
                <small>{participant.club}</small>
                {participant.status !== "withdrawn" ? (
                  <ParticipantSignals
                    onboarding={onboarding.get(participant.id)}
                    movedFrom={
                      participant.statusReason?.startsWith("Flyttet fra ")
                        ? participant.statusReason
                        : null
                    }
                  />
                ) : null}
              </div>
              <dl>
                <div>
                  <dt>Progresjon</dt>
                  <dd>
                    {participant.moved ? "–" : `${participant.progress} %`}
                  </dd>
                </div>
                <div>
                  <dt>Oppmøte</dt>
                  <dd>
                    {participant.moved ? "–" : `${participant.attendance} %`}
                  </dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>
                    {participant.status === "active" ? (
                      <span className="nivaa-sr-only">{signal.label}</span>
                    ) : (
                      <Status tone={statusTone(signal.tone)}>
                        {signal.label}
                      </Status>
                    )}
                  </dd>
                </div>
              </dl>

              <div className={styles.lifecycle}>
                {participant.status === "active" &&
                moveTargets.data.length > 0 ? (
                  <details className={styles.withdraw}>
                    <summary className={styles.inlineButton}>
                      Flytt
                      <span className="nivaa-sr-only"> {participant.name}</span>
                    </summary>
                    <form action={moveEnrollmentAction}>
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
                      <label htmlFor={`move-target-${participant.id}`}>
                        Nytt kurs
                        <span className="nivaa-sr-only">
                          {" "}
                          for {participant.name}
                        </span>
                      </label>
                      <select
                        className={styles.reasonInput}
                        defaultValue=""
                        id={`move-target-${participant.id}`}
                        name="targetCourseRunId"
                        required
                      >
                        <option value="">Velg kurs</option>
                        {moveTargets.data.map((target) => (
                          <option key={target.id} value={target.id}>
                            {target.title.includes(String(target.start_year))
                              ? target.title
                              : `${target.title} ${target.start_year}`}
                          </option>
                        ))}
                      </select>
                      <button
                        className="nivaa-button nivaa-button--secondary"
                        type="submit"
                      >
                        Flytt deltaker
                      </button>
                    </form>
                  </details>
                ) : null}
                {participant.status === "active" ? (
                  <details className={styles.withdraw}>
                    <summary className={styles.inlineButton}>
                      Trekk
                      <span className="nivaa-sr-only"> {participant.name}</span>
                    </summary>
                    <form action={withdrawEnrollmentAction}>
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
                      <label htmlFor={`withdraw-reason-${participant.id}`}>
                        Begrunnelse
                        <span className="nivaa-sr-only">
                          {" "}
                          for å trekke {participant.name}
                        </span>
                      </label>
                      <input
                        className={styles.reasonInput}
                        id={`withdraw-reason-${participant.id}`}
                        name="reason"
                        required
                        type="text"
                      />
                      <button
                        className="nivaa-button nivaa-button--secondary"
                        type="submit"
                      >
                        Trekk deltaker
                      </button>
                    </form>
                  </details>
                ) : null}
                {participant.moved ? (
                  <small>{participant.statusReason}</small>
                ) : null}
                {participant.status === "withdrawn" && !participant.moved ? (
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
                    {participant.statusReason ? (
                      <small>Begrunnelse: {participant.statusReason}</small>
                    ) : null}
                    <button className={styles.inlineButton} type="submit">
                      Gjenåpne
                    </button>
                  </form>
                ) : null}
              </div>
            </article>
          );
        })}
      </section>

      <details className="nivaa-fold">
        <summary>
          <h2>Om kurset</h2>
        </summary>
        <dl className={styles.about}>
          <div>
            <dt>Kurssted</dt>
            <dd>
              <Link href={`/admin/kurssteder#${courseRunId}`}>
                {course.data.location_name ?? "Ikke satt"}
              </Link>
            </dd>
          </div>
          <div>
            <dt>Arrangements-ID</dt>
            <dd>{arrangementId ?? "Settes ved første import"}</dd>
          </div>
          {(sessions.data ?? []).map((session) => (
            <div key={session.id}>
              <dt>
                <Link
                  href={`/admin/courses/${courseRunId}/samlinger?samling=${session.id}#${session.id}`}
                >
                  {session.title}
                </Link>
              </dt>
              <dd>
                {sessionDate.formatRange(
                  new Date(session.starts_at),
                  new Date(session.ends_at),
                )}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </main>
  );
}
