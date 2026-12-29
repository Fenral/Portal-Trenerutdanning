import Link from "next/link";

import { Tick } from "@/features/learning/Tick";
import {
  practiceHref,
  practiceTickAnchor,
} from "@/features/learning/activity-links";
import { ChevronIcon } from "@/features/learning/icons";
import { requireCourseScope } from "@/features/courses/course-scope";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { loadPracticePlan } from "@/features/practice/plan-data";
import {
  requirementState,
  requirementStateLabels,
  type PracticePlan,
  type PracticeRequirement,
} from "@/features/practice/plan-model";
import {
  buildStudyPlanView,
  loadAttendanceTotal,
  loadRequirementAttempts,
  type ExamView,
} from "@/features/studieplan/requirements";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { AboutEducation } from "@/features/studieplan/AboutEducation";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Læringsløp"),
};

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

function Empty({ title, text }: Readonly<{ title: string; text: string }>) {
  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <h1>{title}</h1>
        <p>{text}</p>
      </header>
    </main>
  );
}

function RequirementList({
  courseRunId,
  requirements,
}: Readonly<{
  courseRunId: string;
  requirements: readonly PracticeRequirement[];
}>) {
  return (
    <ul className={styles.reqList} role="list">
      {requirements.map((requirement) => {
        const state = requirementState(requirement);
        return (
          <li key={requirement.id}>
            <Link
              className={styles.req}
              href={practiceHref(
                courseRunId,
                practiceTickAnchor(requirement.id),
              )}
            >
              <Tick done={state === "approved"} />
              <span className={styles.reqCopy}>
                <strong>
                  {requirement.title}
                  {state === "submitted" || state === "revision_required" ? (
                    <span className={styles.reqState} data-state={state}>
                      {requirementStateLabels[state]}
                    </span>
                  ) : null}
                </strong>
              </span>
              <ChevronIcon className={styles.chevron} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ExamRow({ exam }: Readonly<{ exam: ExamView }>) {
  const content = (
    <>
      <Tick done={exam.done} />
      <span className={styles.reqCopy}>
        <strong>
          {exam.title}
          {exam.note ? (
            <span className={styles.reqState}>{exam.note}</span>
          ) : null}
        </strong>
      </span>
      <ChevronIcon className={styles.chevron} />
    </>
  );
  if (exam.href) {
    return (
      <Link className={styles.req} href={exam.href}>
        {content}
      </Link>
    );
  }
  // DAT leveres ikke; administrator registrerer resultatet. Beskrivelsen
  // ligger ett klikk inn.
  return (
    <details className={styles.more}>
      <summary className={styles.req}>{content}</summary>
      <p>{exam.description}</p>
    </details>
  );
}

export default async function StudyPlanPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const learningPath = await loadStudentLearningPath(
    client,
    await requireCourseScope(client, "/student/studieplan", query),
  );

  if (!learningPath) {
    return (
      <Empty
        text="Når læringsløpet er publisert, ser du alle kravene her."
        title="Læringsløpet vises her"
      />
    );
  }

  const [attendance, attempts] = await Promise.all([
    loadAttendanceTotal(client, learningPath.courseRunId),
    loadRequirementAttempts(client, learningPath.enrollmentId),
  ]);
  const view = buildStudyPlanView(learningPath, attendance, attempts);
  if (!view) {
    return (
      <Empty
        text="Kurset er ikke knyttet til Trener 1, 2 eller 3, så det har ikke noe læringsløp her."
        title="Ingen læringsløp for dette kurset"
      />
    );
  }

  let practicePlan: PracticePlan | null = null;
  if (view.practice) {
    try {
      practicePlan = await loadPracticePlan(client, view.practice.id);
    } catch {
      // Uten plan vises tallene fra kravene alene.
    }
  }
  const { plan } = view;
  const mandatory =
    practicePlan?.requirements.filter((item) => item.kind === "mandatory") ??
    [];
  const electives =
    practicePlan?.requirements.filter((item) => item.kind === "elective") ?? [];
  const electivesApproved = electives.filter(
    (item) => item.status === "approved",
  ).length;
  const allDone = view.doneCount === view.gates.length;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <h1>Læringsløp</h1>
      </header>

      <section aria-labelledby="krav-title" className={styles.card}>
        <header className={styles.cardHead}>
          <h2 id="krav-title">Krav for godkjenning</h2>
          <span className={styles.count} data-done={allDone}>
            <strong>{view.doneCount}</strong> av {view.gates.length}
          </span>
        </header>
        <ol className={styles.gates}>
          {view.gates.map((gate) => (
            <li key={gate.id}>
              <Link className={styles.gate} href={gate.href}>
                <Tick done={gate.done} />
                <span className={styles.gateCopy}>
                  <strong>{gate.title}</strong>
                  {gate.deadline ? <span>{gate.deadline}</span> : null}
                </span>
                <span className={styles.gateProgress}>{gate.progress}</span>
                <ChevronIcon className={styles.chevron} />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {/* Kravene står øverst med lenke videre. Listene under er detaljene. */}
      <details className={`${styles.card} ${styles.fold}`}>
        <summary className={styles.cardHead}>
          <h2>Praksis i klubb</h2>
          <ChevronIcon className={styles.chevron} />
        </summary>

        {practicePlan && practicePlan.requirements.length > 0 ? (
          <div className={styles.reqGroups}>
            <section
              aria-labelledby="obligatorisk-title"
              className={styles.reqGroup}
              data-kind="mandatory"
            >
              <header>
                <h3 id="obligatorisk-title">Obligatorisk</h3>
                <span>
                  {
                    mandatory.filter((item) => item.status === "approved")
                      .length
                  }{" "}
                  av {mandatory.length}
                </span>
              </header>
              <RequirementList
                courseRunId={view.courseRunId}
                requirements={mandatory}
              />
            </section>
            <section
              aria-labelledby="valgfrie-title"
              className={styles.reqGroup}
              data-kind="elective"
            >
              <header>
                <h3 id="valgfrie-title">
                  Velg {practicePlan.electivesRequired}
                </h3>
                <span>
                  {Math.min(electivesApproved, practicePlan.electivesRequired)}{" "}
                  av {practicePlan.electivesRequired}
                </span>
              </header>
              <RequirementList
                courseRunId={view.courseRunId}
                requirements={electives}
              />
            </section>
          </div>
        ) : (
          <p className={styles.muted}>Ingen arbeidskrav ennå.</p>
        )}
      </details>

      {plan.exams.length > 0 ? (
        <details className={`${styles.card} ${styles.fold}`}>
          <summary className={styles.cardHead}>
            <h2>Eksamen</h2>
            <ChevronIcon className={styles.chevron} />
          </summary>
          {view.exams.length > 0 ? (
            <ul className={styles.reqList} role="list">
              {view.exams.map((exam) => (
                <li key={exam.id}>
                  <ExamRow exam={exam} />
                </li>
              ))}
            </ul>
          ) : (
            <ul className={styles.reqList} role="list">
              {plan.exams.map((exam) => (
                <li key={exam.title}>
                  <details className={styles.more}>
                    <summary className={styles.req}>
                      <Tick done={false} />
                      <span className={styles.reqCopy}>
                        <strong>{exam.title}</strong>
                      </span>
                      <ChevronIcon className={styles.chevron} />
                    </summary>
                    <p>{exam.description}</p>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </details>
      ) : null}

      <AboutEducation plan={plan} />
    </main>
  );
}
