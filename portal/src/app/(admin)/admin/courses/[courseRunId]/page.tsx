import { SelectField, TextField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import type { CSSProperties } from "react";

import { BackIcon } from "@/features/learning/icons";
import {
  courseHasLearningPath,
  listLearningPathSources,
} from "@/features/courses/copy-learning-path";
import { notFound } from "next/navigation";

import { loadEnrollmentAttempts } from "@/features/assessment/attempts";
import { isAdministrator } from "@/features/access/require-administrator";
import {
  loadCourseOnboarding,
  signInLabel,
  type Onboarding,
} from "@/features/notifications/undelivered";
import {
  isTemplateRun,
  loadMoveTargets,
} from "@/features/courses/move-targets";
import { loadRequirementProgress } from "@/features/courses/requirement-progress";
import { sortDemoParticipants } from "@/features/demo/participants";
import { loadMatrixCourses } from "@/features/reporting/completion-matrix";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  reopenEnrollmentAction,
  withdrawEnrollmentAction,
  copyLearningPathAction,
} from "./actions";
import { MoveTo } from "./MoveTo";
import { RequirementCells } from "./RequirementCells";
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
  withdrawn: { symbol: "⊘", label: "Sluttet", tone: "attention" },
};

const movedSignal = { symbol: "→", label: "Flyttet", tone: "neutral" };

const notices: Readonly<
  Record<string, Readonly<{ text: string; ok: boolean }>>
> = {
  "lifecycle-withdrawn": {
    text: "Deltakeren er merket som sluttet. Progresjonen er tatt vare på i tre år, og kan hentes opp på et senere kurs. Angre med «Gjenåpne».",
    ok: true,
  },
  "lifecycle-reopened": {
    text: "Deltakeren er gjenåpnet og har tilgang igjen. Frister er uendret.",
    ok: true,
  },
  "lifecycle-reason-required": {
    text: "Skriv en begrunnelse før deltakeren merkes som sluttet.",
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
  "move-expired": {
    text: "Kurset deltakeren gikk på, var ferdig for mer enn tre år siden. Progresjonen gjelder ikke lenger, og ingenting er flyttet.",
    ok: false,
  },
  "move-other-course": {
    text: "Deltakeren er alt på et annet kurs. Ingenting er flyttet.",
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
  "material-missing": {
    text: "Kurset er opprettet, men program og presentasjoner ble ikke kopiert. Legg dem inn under «Samlinger».",
    ok: false,
  },
  "course-saved": { text: "Kurset er lagret.", ok: true },
  "course-moved": {
    text: "Kurset er lagret. Det nye kursstedet står på tavla, og deltakerne får det på e-post.",
    ok: true,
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

/**
 * Bare det noen må se på: ikke kommet fram, eller flyttet hit. Hvor mange som
 * aldri har logget inn, står i kolonneoverskriften, ikke på hver rad.
 */
function ParticipantSignals({
  movedFrom,
  onboarding,
}: Readonly<{ movedFrom: string | null; onboarding?: Onboarding }>) {
  const undelivered = ["failed", "bounced", "expired"].includes(
    onboarding?.welcome?.outcome ?? "",
  );
  return (
    <>
      {undelivered ? (
        <Status tone="error">E-posten kom ikke fram</Status>
      ) : null}
      {movedFrom ? <small>{movedFrom}</small> : null}
      {onboarding && !onboarding.lastSignInAt ? (
        <span className="nivaa-sr-only">{signInLabel(null)}</span>
      ) : null}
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
    .select("id,title,template_id,start_year,location_name,ends_on,status")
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

  const cancelled = course.data.status === "cancelled";
  const canPickUp =
    !cancelled &&
    !isTemplateRun(course.data.title) &&
    course.data.ends_on >= new Date().toISOString().slice(0, 10);
  const hasLearningPath = await courseHasLearningPath(admin, courseRunId);
  const learningPathSources = hasLearningPath
    ? []
    : await listLearningPathSources(
        admin,
        course.data.template_id,
        courseRunId,
      );

  // Flytting krever samme nivå. Avsluttede kurs er med, så en feil kan angres.
  const moveTargets = await loadMoveTargets(
    admin,
    course.data.template_id,
    courseRunId,
  );

  const enrollments = await admin
    .from("enrollments")
    .select("id,profile_id,status,status_reason,moved_to_course_run_id")
    .eq("course_run_id", courseRunId);
  if (enrollments.error) throw new Error(enrollments.error.message);
  const enrollmentRows = enrollments.data ?? [];
  const profileIds = enrollmentRows.map((enrollment) => enrollment.profile_id);
  const [onboarding, profiles, requirements, teachers, accounts, attempts] =
    await Promise.all([
      loadCourseOnboarding(serverClient, courseRunId),
      profileIds.length
        ? admin
            .from("profiles")
            .select("id,display_name,club_name,normalized_email")
            .in("id", profileIds)
        : Promise.resolve({ data: [], error: null }),
      loadMatrixCourses(serverClient, [courseRunId]).then(([matrixCourse]) =>
        matrixCourse
          ? loadRequirementProgress(
              admin,
              courseRunId,
              matrixCourse,
              new Set(
                enrollmentRows
                  .filter((enrollment) => enrollment.status === "completed")
                  .map((enrollment) => enrollment.id as string),
              ),
            )
          : null,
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
      loadEnrollmentAttempts(
        admin,
        enrollmentRows.map((enrollment) => enrollment.id as string),
      ),
    ]);
  for (const result of [profiles, teachers, accounts]) {
    if (result.error) throw new Error(result.error.message);
  }

  const profileById = new Map(
    (profiles.data ?? []).map((profile) => [profile.id, profile]),
  );
  const participants = sortDemoParticipants(
    enrollmentRows.map((enrollment) => {
      const profile = profileById.get(enrollment.profile_id);
      return {
        ...enrollment,
        statusReason: enrollment.status_reason,
        moved: enrollment.moved_to_course_run_id !== null,
        name: profile?.display_name ?? "Ukjent deltaker",
        club: profile?.club_name ?? "Ukjent klubb",
        email: profile?.normalized_email ?? "",
      };
    }),
    (participant) => participant.name,
  );
  const failedThirdAttempt = new Set(
    attempts.all
      .filter((attempt) => attempt.failed)
      .map((attempt) => attempt.enrollmentId),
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
  const columns = requirements?.columns ?? [];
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

  const neverSignedIn = participants.filter((participant) => {
    const state = onboarding.get(participant.id);
    return participant.status !== "withdrawn" && state && !state.lastSignInAt;
  }).length;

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
            className="ds-button"
            data-variant="secondary"
            href={`/admin/courses/${courseRunId}/samlinger`}
          >
            Samlinger
          </Link>
          <Link
            className="ds-button"
            data-variant="secondary"
            href={`/admin/courses/${courseRunId}/frister`}
          >
            Frister
          </Link>
          <Link
            className="ds-button"
            data-variant="secondary"
            href={`/admin/courses/${courseRunId}/eksamen`}
          >
            Eksamen
          </Link>
          <Link
            className="ds-button"
            data-variant="secondary"
            href={`/admin/courses/${courseRunId}/praksis`}
          >
            Praksis
          </Link>
          <Link
            className="ds-button"
            data-variant="secondary"
            href={`/admin/courses/${courseRunId}/tavle`}
          >
            Tavle
          </Link>
          <Link
            className="ds-button"
            data-variant="secondary"
            href={`/admin/brukere?kurs=${courseRunId}`}
          >
            Brukere
          </Link>
          {canPickUp ? (
            <Link
              className="ds-button"
              data-variant="secondary"
              href={`/admin/courses/${courseRunId}/hent`}
            >
              Hent opp
              <span className="nivaa-sr-only"> fra tidligere kurs</span>
            </Link>
          ) : null}
          <Link
            className="ds-button"
            data-variant="secondary"
            href={`/admin/reports/kurs/${courseRunId}`}
          >
            Rapport
          </Link>
          {cancelled ? null : (
            <Link
              aria-label="Rediger navn og kurssted"
              className="ds-button"
              data-variant="secondary"
              href={`/admin/courses/${courseRunId}/rediger`}
            >
              Rediger
            </Link>
          )}
          <Link
            aria-label="Dupliser som neste sesong"
            className="ds-button"
            data-variant="secondary"
            href={`/admin/courses/new?fra=${courseRunId}`}
          >
            Dupliser
          </Link>
        </nav>
      </header>

      {notice ? (
        <Notice tone={notice.ok ? "success" : "danger"}>{notice.text}</Notice>
      ) : null}
      {notice ? <ConsumeNotice /> : null}

      {cancelled ? (
        <Notice tone="warning">
          Kurset er avlyst. Deltakerne kan hentes opp på et annet kurs.
        </Notice>
      ) : null}

      {hasLearningPath || cancelled ? null : (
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
              <SelectField
                label="Kopier fra"
                id="path-source"
                name="sourceCourseRunId"
                required
              >
                {learningPathSources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.title}
                  </option>
                ))}
              </SelectField>
              <Button priority="primary" type="submit">
                Kopier
              </Button>
            </form>
          )}
        </section>
      )}

      {cancelled || setupSteps.every((step) => step.done) ? null : (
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
                  <Link
                    className="ds-button"
                    data-variant="secondary"
                    href={step.href}
                  >
                    {step.action}
                    <span className="nivaa-sr-only">
                      {" "}
                      {step.label.toLowerCase()}
                    </span>
                  </Link>
                )}
                {!step.done && step.label === "Deltakere" && canPickUp ? (
                  <Link
                    className="ds-button"
                    data-variant="secondary"
                    href={`/admin/courses/${courseRunId}/hent`}
                  >
                    Hent opp
                    <span className="nivaa-sr-only"> fra tidligere kurs</span>
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        aria-label="Deltakere i kullet"
        className={styles.participants}
        style={{ "--requirements": columns.length } as CSSProperties}
      >
        <div aria-hidden="true" className={styles.listHead}>
          <span>
            Deltaker
            {neverSignedIn > 0 ? (
              <small>{neverSignedIn} aldri logget inn</small>
            ) : null}
          </span>
          {columns.map((column) => (
            <span key={column.id}>
              {column.label}
              <small>
                {column.doneCount} av {requirements?.rows.size} ferdig
              </small>
            </span>
          ))}
          <span />
        </div>
        {participants.map((participant) => {
          const signal = participant.moved
            ? movedSignal
            : (statusSignals[participant.status] ?? statusSignals.active);
          const row = requirements?.rows.get(participant.id);
          const href = `/admin/courses/${courseRunId}/deltaker/${participant.id}`;
          const open =
            participant.status === "active" ||
            participant.status === "completed";
          return (
            <article
              className={
                open
                  ? `nivaa-click-row ${styles.participant}`
                  : styles.participant
              }
              data-deltaker={participant.id}
              data-status={participant.status}
              id={`deltaker-${participant.id}`}
              key={participant.id}
            >
              <div className={styles.identity}>
                {open ? (
                  <Link className="nivaa-click-link" href={href}>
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
                {failedThirdAttempt.has(participant.id) ? (
                  <Status tone="error">Strøket på tredje forsøk</Status>
                ) : null}
                {participant.status === "active" ? (
                  <span className="nivaa-sr-only">{signal.label}</span>
                ) : (
                  <span className={styles.badge}>
                    <Status tone={statusTone(signal.tone)}>
                      {signal.label}
                    </Status>
                  </span>
                )}
              </div>
              {open && row && columns.length > 0 ? (
                <dl>
                  <RequirementCells columns={columns} href={href} row={row} />
                </dl>
              ) : null}

              <div className={styles.lifecycle}>
                {participant.status === "active" ? (
                  <MoveTo
                    courseRunId={courseRunId}
                    enrollmentId={participant.id}
                    name={participant.name}
                    targets={moveTargets}
                  />
                ) : null}
                {participant.status === "active" ? (
                  <details className={styles.withdraw}>
                    <summary
                      className="ds-button"
                      data-color="neutral"
                      data-density="compact"
                      data-variant="secondary"
                    >
                      Merk sluttet
                      <span className="nivaa-sr-only">
                        : {participant.name}
                      </span>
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
                      <TextField
                        label={
                          <>
                            Begrunnelse
                            <span className="nivaa-sr-only">
                              {" "}
                              for at {participant.name} har sluttet
                            </span>
                          </>
                        }
                        id={`withdraw-reason-${participant.id}`}
                        name="reason"
                        required
                      />
                      <button
                        className="ds-button"
                        data-variant="secondary"
                        type="submit"
                      >
                        Lagre
                      </button>
                    </form>
                  </details>
                ) : null}
                {participant.moved ? (
                  <small>{participant.statusReason}</small>
                ) : null}
                {participant.status === "withdrawn" &&
                !participant.moved &&
                !cancelled ? (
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
                    <button
                      className="ds-button"
                      data-color="neutral"
                      data-density="compact"
                      data-variant="secondary"
                      type="submit"
                    >
                      Gjenåpne
                    </button>
                  </form>
                ) : null}
              </div>
            </article>
          );
        })}
      </section>

      <details className="ds-details">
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
