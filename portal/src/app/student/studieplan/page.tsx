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
  type ExamView,
} from "@/features/studieplan/requirements";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { StudyPlanTabs } from "@/features/studieplan/StudyPlanTabs";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Studieplan"),
};

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

function Empty({ title, text }: Readonly<{ title: string; text: string }>) {
  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">Studieplan</p>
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
        const showState = state !== "not_started" && state !== "approved";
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
                  {showState ? (
                    <span className={styles.reqState} data-state={state}>
                      {requirementStateLabels[state]}
                    </span>
                  ) : null}
                </strong>
                <span>{requirement.description}</span>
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
          {exam.note && !exam.done ? (
            <span className={styles.reqState}>{exam.note}</span>
          ) : null}
        </strong>
        {exam.description ? <span>{exam.description}</span> : null}
      </span>
    </>
  );
  // DAT leveres ikke; kurslæreren registrerer resultatet.
  if (!exam.href) return <div className={styles.req}>{content}</div>;
  return (
    <Link className={styles.req} href={exam.href}>
      {content}
      <ChevronIcon className={styles.chevron} />
    </Link>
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
        text="Når kurset ditt har fått publisert læringsløpet, ser du studieplanen og kravene her."
        title="Studieplanen vises her"
      />
    );
  }

  const attendance = await loadAttendanceTotal(
    client,
    learningPath.courseRunId,
  );
  const view = buildStudyPlanView(learningPath, attendance);
  if (!view) {
    return (
      <Empty
        text="Kurset er ikke knyttet til Trener 1, 2 eller 3, så det har ingen studieplan her."
        title="Ingen studieplan for dette kurset"
      />
    );
  }

  let practicePlan: PracticePlan | null = null;
  if (view.practice) {
    try {
      practicePlan = await loadPracticePlan(client, view.practice.id);
    } catch {
      // Uten plan vises tallene fra studieplanen alene.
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
        <p className="nivaa-eyebrow">{view.courseTitle}</p>
        <h1>Studieplan</h1>
        <p>
          {plan.title} · {plan.nifLevel}. Trener for{" "}
          {plan.targetGroup.toLowerCase()}. Her ser du hva som skal til for å
          bli godkjent, og hvor du gjør hver del.
        </p>
      </header>

      <StudyPlanTabs active="plan" courseRunId={learningPath.courseRunId} />

      <section aria-labelledby="krav-title" className={styles.card}>
        <header className={styles.cardHead}>
          <h2 id="krav-title">Krav for godkjenning</h2>
          <span className={styles.count} data-done={allDone}>
            <strong>{view.doneCount}</strong> av {view.gates.length} områder
            oppfylt
          </span>
        </header>
        <ol className={styles.gates}>
          {view.gates.map((gate) => (
            <li key={gate.id}>
              <Link className={styles.gate} href={gate.href}>
                <Tick done={gate.done} />
                <span className={styles.gateCopy}>
                  <strong>{gate.title}</strong>
                  <span>{gate.rule}</span>
                </span>
                <span className={styles.gateProgress}>{gate.progress}</span>
                <span className={styles.gateLink}>
                  {gate.linkLabel}
                  <ChevronIcon className={styles.chevron} />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="praksis-title" className={styles.card}>
        <header className={styles.cardHead}>
          <h2 id="praksis-title">Praksis i klubb</h2>
          <Link
            className={`nivaa-row-button ${styles.headLink}`}
            href={practiceHref(view.courseRunId)}
          >
            Før praksis <span aria-hidden="true">→</span>
          </Link>
        </header>
        <p className={styles.lead}>
          {plan.practice.summary} Praksiskravet er minst{" "}
          {plan.practice.minimumHours} timer, og inntil 20 % av dem kan være
          planlegging og evaluering.
        </p>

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
                  av {mandatory.length} godkjent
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
                  Velg minst {practicePlan.electivesRequired} av{" "}
                  {electives.length}
                </h3>
                <span>
                  {Math.min(electivesApproved, practicePlan.electivesRequired)}{" "}
                  av {practicePlan.electivesRequired} godkjent
                </span>
              </header>
              <RequirementList
                courseRunId={view.courseRunId}
                requirements={electives}
              />
            </section>
          </div>
        ) : (
          <p className={styles.muted}>
            Arbeidskravene i praksisen er ikke lagt inn for kurset ennå.
          </p>
        )}
        <p className={styles.note}>{plan.practice.supervisor}</p>
      </section>

      {plan.exams.length > 0 ? (
        <section aria-labelledby="eksamen-title" className={styles.card}>
          <header className={styles.cardHead}>
            <h2 id="eksamen-title">Eksamen</h2>
            <span className={styles.count}>
              {view.exams.filter((exam) => exam.done).length} av{" "}
              {view.exams.length || plan.exams.length} bestått
            </span>
          </header>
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
                  <div className={styles.req}>
                    <Tick done={false} />
                    <span className={styles.reqCopy}>
                      <strong>{exam.title}</strong>
                      <span>{exam.description}</span>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section aria-labelledby="om-title" className={styles.card}>
        <header className={styles.cardHead}>
          <h2 id="om-title">Om utdanningen</h2>
        </header>
        <dl className={styles.facts}>
          {plan.facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
        <h3 className={styles.rulesTitle}>Regler</h3>
        <ul className={styles.rules}>
          {plan.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
