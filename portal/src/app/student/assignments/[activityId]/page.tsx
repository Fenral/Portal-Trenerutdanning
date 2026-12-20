import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import type { StatusTone } from "@/components/ui/Status";
import { describeReviewDecision } from "@/features/assessment/assignments/review-decision";
import {
  loadStudentAssignment,
  type StudentAssignment,
} from "@/features/assessment/assignments/submit";
import {
  COURSE_SCOPE_PARAM,
  withCourseScope,
} from "@/features/courses/my-courses";
import { retakeDeadlines } from "@/features/exams/retake-deadlines";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { maxUploadBytes } from "@/features/assessment/assignments/upload";

import { AssignmentUploadForm } from "./AssignmentUploadForm";
import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Innlevering"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ activityId: string }>;
  searchParams: Promise<{
    notice?: string;
    fra?: string;
    [COURSE_SCOPE_PARAM]?: string;
  }>;
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

/**
 * STU-08: statusen her må si det samme som lista (`student/assignments/
 * page.tsx`) og bruke samme uttømmende vedtaksmapping som lærerens
 * vurderingsside — ellers kan en F-vurdering vises som fullført ett sted og
 * "Vurdert" uten karakter et annet. Siste vurdering (reviews[0]) er faktisk
 * vedtak; status alene vet ikke om en "graded" er A eller F.
 */
function assignmentStatusDisplay(
  status: StudentAssignment["status"],
  latestReview: StudentAssignment["reviews"][number] | undefined,
): Readonly<{ title: string; tone: StatusTone }> | null {
  if (!status) return null;
  if (status === "draft") return { title: "Kladd", tone: "neutral" };
  if (status === "submitted")
    return { title: "Sendt til vurdering", tone: "info" };
  if (latestReview) {
    const decision = describeReviewDecision(
      latestReview.action,
      latestReview.scale,
      latestReview.resultValue,
    );
    return { title: decision.label, tone: decision.tone };
  }
  // Sikkerhetsnett: status sier utbedring/godkjent/vurdert, men historikken
  // mangler raden. Vis en nøytral variant av faktisk status i stedet for å
  // late som ingenting er bestemt.
  if (status === "revision_required")
    return { title: "Må utbedres", tone: "warning" };
  if (status === "approved") return { title: "Godkjent", tone: "success" };
  return { title: "Vurdert", tone: "info" };
}

function isPast(timestamp: string): boolean {
  return new Date(timestamp).getTime() < Date.now();
}

function noticeCopy(notice: string | undefined): ReactNode | null {
  if (notice === "file-required") return "Velg et dokument før du sender inn.";
  if (notice === "file-type")
    return "Filtypen samsvarer ikke med innholdet i filen.";
  // STU-03: «be kurslæreren» må være en vei, ikke bare en oppfordring.
  if (notice === "deadline")
    return (
      <>
        Fristen er utløpt.{" "}
        <Link className={styles.noticeLink} href="/student/messages#ny-samtale">
          Be kurslæreren om en ny frist
        </Link>
        .
      </>
    );
  if (notice === "file-size")
    return "Fila er for stor. Se grensen under filvalget.";
  if (notice === "upload-failed")
    return "Opplastingen ble avbrutt. Sjekk nettforbindelsen og prøv igjen.";
  if (notice === "error")
    return "Innleveringen kunne ikke registreres. Prøv igjen.";
  if (notice === "submitted") return "Ny versjon er sendt til kurslæreren.";
  return null;
}

export default async function StudentAssignmentPage({
  params,
  searchParams,
}: PageProps) {
  const [{ activityId }, query] = await Promise.all([params, searchParams]);
  const client = await createSupabaseServerClient();

  let assignment;

  try {
    assignment = await loadStudentAssignment(client, activityId);
  } catch {
    notFound();
  }

  // Innleveringen hører til ett kurs. Skallet leser kurset fra ?kurs=, så
  // URL-en rettes til innleveringens kurs før noe vises.
  if (query[COURSE_SCOPE_PARAM] !== assignment.courseRunId) {
    const target = new URLSearchParams();
    if (query.notice) target.set("notice", query.notice);
    if (query.fra) target.set("fra", query.fra);
    target.set(COURSE_SCOPE_PARAM, assignment.courseRunId);
    redirect(`/student/assignments/${activityId}?${target.toString()}`);
  }

  const canSubmit =
    assignment.status === null ||
    assignment.status === "draft" ||
    assignment.status === "revision_required";
  // Uten denne sjekken lastes hele fila opp før databasen avviser den.
  const deadlinePassed = isPast(assignment.effectiveDeadline);
  const notice = noticeCopy(query.notice);
  const latestReview = assignment.reviews[0];
  const status = assignmentStatusDisplay(assignment.status, latestReview);
  const backLink = assignmentBackLink(query.fra, assignment.courseRunId);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href={backLink.href}>
        ← {backLink.label}
      </Link>

      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Innlevering</p>
          <h1>{assignment.title}</h1>
          <p>{assignment.instructions}</p>
        </div>
        <div className={styles.deadline}>
          <span>Gjeldende frist</span>
          <strong>
            {dateFormatter.format(new Date(assignment.effectiveDeadline))}
          </strong>
          {status?.tone === "success" ? null : (
            <>
              <span>Ny frist ved stryk</span>
              <ol className={styles.retakes}>
                {retakeDeadlines(assignment.effectiveDeadline).map(
                  (date, index) => (
                    <li key={date.toISOString()}>
                      <span>Forsøk {index + 2}</span>
                      <time dateTime={date.toISOString()}>
                        {dateFormatter.format(date)}
                      </time>
                    </li>
                  ),
                )}
              </ol>
            </>
          )}
        </div>
      </header>

      {status ? (
        <section className={styles.statusCard} data-tone={status.tone}>
          <span aria-hidden="true">
            {status.tone === "success"
              ? "✓"
              : status.tone === "error"
                ? "!"
                : "→"}
          </span>
          <div>
            <p className={styles.eyebrow}>Status</p>
            <h2>{status.title}</h2>
            <p>
              {assignment.status === "submitted"
                ? "Kurslæreren har mottatt dokumentet og vurderer det."
                : assignment.status === "revision_required"
                  ? "Les tilbakemeldingen, utbedre dokumentet og send inn en ny versjon."
                  : assignment.status === "approved"
                    ? "Arbeidskravet er godkjent og progresjonen er oppdatert."
                    : assignment.status === "graded"
                      ? status.tone === "error"
                        ? "Arbeidskravet er vurdert til stryk. Les tilbakemeldingen for hva som må gjøres videre."
                        : "Arbeidskravet er vurdert og karakteren er satt."
                      : "Siste status for innleveringen din."}
            </p>
          </div>
        </section>
      ) : null}

      {notice ? (
        <p
          className={styles.notice}
          data-success={query.notice === "submitted" || undefined}
          role={query.notice === "submitted" ? "status" : "alert"}
        >
          {notice}
        </p>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          {latestReview ? (
            <section className={styles.feedback}>
              <p className={styles.eyebrow}>Tilbakemelding fra kurslærer</p>
              <blockquote>{latestReview.comment}</blockquote>
              <time dateTime={latestReview.reviewedAt}>
                {dateFormatter.format(new Date(latestReview.reviewedAt))}
              </time>
            </section>
          ) : null}

          {canSubmit && deadlinePassed ? (
            <p className={styles.notice} role="status">
              {noticeCopy("deadline")}
            </p>
          ) : canSubmit ? (
            <AssignmentUploadForm
              activityId={assignment.activityId}
              enrollmentId={assignment.enrollmentId}
              firstVersion={assignment.versions.length === 0}
              maxBytes={maxUploadBytes()}
            />
          ) : null}

          <section className={styles.history}>
            <div>
              <p className={styles.eyebrow}>Historikk</p>
              <h2>Innleverte versjoner</h2>
            </div>
            {assignment.versions.length === 0 ? (
              <p>Ingen versjoner er sendt inn ennå.</p>
            ) : (
              <ol>
                {[...assignment.versions].reverse().map((version) => (
                  <li key={version.id}>
                    <div>
                      <strong>Versjon {version.versionNumber}</strong>
                      <time dateTime={version.submittedAt}>
                        {dateFormatter.format(new Date(version.submittedAt))}
                      </time>
                    </div>
                    {version.note ? <p>{version.note}</p> : null}
                    {version.attachments.map((attachment) => (
                      <a
                        href={`/resources/${attachment.id}?download=1`}
                        key={attachment.id}
                      >
                        Last ned {attachment.filename}
                      </a>
                    ))}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className={styles.aside}>
          <p className={styles.eyebrow}>Vurdering</p>
          <h2>
            {assignment.assessmentScale === "pass_fail"
              ? "Godkjent / ikke godkjent"
              : "Karakter A–F"}
          </h2>
          <p>
            Tidligere versjoner blir liggende som skrivebeskyttet historikk når
            du sender inn på nytt.
          </p>
        </aside>
      </div>
    </main>
  );
}

/**
 * Tilbakelenken peker dit studenten kom fra: Eksamen-lista, Studieplan eller
 * (standard) pensumet. `fra` settes av lenkene på de to første.
 */
function assignmentBackLink(
  from: string | undefined,
  courseRunId: string,
): Readonly<{ href: string; label: string }> {
  if (from === "eksamen") {
    return {
      href: withCourseScope("/student/assignments", courseRunId),
      label: "Til eksamen",
    };
  }
  if (from === "studieplan") {
    return {
      href: withCourseScope("/student/studieplan", courseRunId),
      label: "Til studieplanen",
    };
  }
  return { href: `/student/courses/${courseRunId}`, label: "Til pensumet" };
}
