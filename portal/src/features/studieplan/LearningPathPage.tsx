import Link from "next/link";
import type { ReactNode } from "react";

import type { StudentAttendanceOverview } from "@/features/attendance/student-overview";
import type { DiplomaCardData } from "@/features/completion/diploma-card-data";
import { withCourseScope } from "@/features/courses/my-courses";
import { PensumThemes } from "@/features/learning/PensumThemes";
import { Tick } from "@/features/learning/Tick";
import {
  practiceHref,
  practiceTickAnchor,
} from "@/features/learning/activity-links";
import { ChevronIcon } from "@/features/learning/icons";
import { pensumView } from "@/features/learning/pensum";
import { sessionPageHref } from "@/features/learning/session-pages";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { itemAnchor } from "@/features/learning/theme-items";
import {
  requirementDone,
  requirementState,
  requirementStateLabels,
  type PracticePlan,
  type PracticeRequirement,
} from "@/features/practice/plan-model";
import { countLabel } from "@/lib/plural";

import { AboutEducation } from "./AboutEducation";
import { NextStepButtons } from "./NextStepButtons";
import { svarProps, type AnswerKey } from "./answers";
import { nextStep, type NextStep } from "./next-step";
import {
  pensumProgress,
  type ExamView,
  type RequirementGate,
  type StudyPlanView,
} from "./requirements";

import styles from "./LearningPathPage.module.css";

/** Rekkefølgen og navnene på raden er deltakerens; pensum er det man gjør mest. */
const ROWS = [
  { id: "pensum", title: "Pensum" },
  { id: "practice", title: "Praksis i klubb" },
  { id: "attendance", title: "Oppmøte" },
  { id: "exams", title: "Eksamen" },
] as const;

type RowId = (typeof ROWS)[number]["id"];

const ANSWER_KEY: Readonly<Record<RowId, AnswerKey>> = {
  pensum: "pensum",
  practice: "praksis",
  attendance: "oppmote",
  exams: "eksamen",
};

function DetailRow({
  done,
  href,
  note,
  title,
}: Readonly<{
  done: boolean;
  href: string;
  note?: string | null;
  title: string;
}>) {
  return (
    <li>
      <Link className={styles.detail} href={href}>
        <Tick done={done} />
        <span>{title}</span>
        {note ? <small>{note}</small> : <span />}
        <ChevronIcon className={styles.arrow} />
      </Link>
    </li>
  );
}

function PracticeBody({
  courseRunId,
  plan,
}: Readonly<{ courseRunId: string; plan: PracticePlan | null }>) {
  const requirements = plan?.requirements ?? [];
  if (!plan || requirements.length === 0) {
    return <p className={styles.muted}>Ingen arbeidskrav ennå.</p>;
  }
  const row = (requirement: PracticeRequirement) => {
    const state = requirementState(requirement);
    return (
      <DetailRow
        done={state === "done"}
        href={practiceHref(courseRunId, practiceTickAnchor(requirement.id))}
        key={requirement.id}
        note={
          state === "revision_required" ? requirementStateLabels[state] : null
        }
        title={requirement.title}
      />
    );
  };
  const mandatory = requirements.filter((item) => item.kind === "mandatory");
  const electives = requirements.filter((item) => item.kind === "elective");
  const chosen = Math.min(
    electives.filter(requirementDone).length,
    plan.electivesRequired,
  );
  return (
    <>
      <ul className={styles.details}>{mandatory.map(row)}</ul>
      {electives.length > 0 ? (
        <>
          <h3 className={styles.group}>
            Velg {plan.electivesRequired}
            <span>
              {chosen} av {plan.electivesRequired}
            </span>
          </h3>
          <ul className={styles.details}>{electives.map(row)}</ul>
        </>
      ) : null}
    </>
  );
}

function ExamRow({ exam }: Readonly<{ exam: ExamView }>) {
  if (exam.href) {
    return (
      <DetailRow
        done={exam.done}
        href={exam.href}
        note={exam.note}
        title={exam.title}
      />
    );
  }
  // DAT leveres ikke; administrator registrerer resultatet. Beskrivelsen
  // ligger ett klikk inn.
  return (
    <li>
      <details>
        <summary className={styles.detail}>
          <Tick done={exam.done} />
          <span>{exam.title}</span>
          {exam.note ? <small>{exam.note}</small> : <span />}
          <ChevronIcon className={styles.chevron} />
        </summary>
        <p className={styles.muted}>{exam.description}</p>
      </details>
    </li>
  );
}

function Row({
  children,
  done,
  id,
  note,
  open,
  title,
  value,
}: Readonly<{
  children: ReactNode;
  done: boolean;
  id: RowId;
  note: string | null;
  open: boolean;
  title: string;
  value: string;
}>) {
  return (
    <li className={styles.requirement} id={`krav-${id}`}>
      <details name="krav" open={open} suppressHydrationWarning>
        <summary className={styles.head} data-done={done}>
          <Tick done={done} />
          <span className={styles.name}>
            <h2>{title}</h2>
            {done || !note ? null : <small>{note}</small>}
          </span>
          {done ? (
            // Haken leses alt opp som «Fullført».
            <span
              aria-hidden="true"
              className={styles.value}
              {...svarProps(ANSWER_KEY[id], { done: true })}
            >
              Fullført
            </span>
          ) : (
            <span
              className={styles.value}
              data-text={!/\d/.test(value)}
              {...svarProps(ANSWER_KEY[id], { done: false })}
            >
              {value}
            </span>
          )}
          <ChevronIcon className={styles.chevron} />
        </summary>
        <div className={styles.body}>{children}</div>
      </details>
    </li>
  );
}

function NextBox({
  deadline,
  learningPath,
  step,
}: Readonly<{
  deadline: string | null;
  learningPath: StudentLearningPathView;
  step: Exclude<NextStep, { kind: "waiting" }>;
}>) {
  return (
    <section aria-labelledby="neste-title" className={styles.next}>
      <div>
        <p>
          {step.kind === "locked" ? "Låst" : "Neste steg"}
          {deadline ? ` · Frist ${deadline}` : null}
        </p>
        <h2 id="neste-title" {...svarProps("neste")}>
          {step.title}
        </h2>
        {step.kind === "locked" ? <p>{step.text}</p> : null}
      </div>
      {step.kind === "locked" ? null : (
        <div className={styles.buttons}>
          <NextStepButtons learningPath={learningPath} step={step} />
        </div>
      )}
    </section>
  );
}

/**
 * Læringsløp og Pensum på én side (Sivert 29.12.2026): det skal være enkelt å
 * se hva som må gjøres, og enkelt når alt er fullført. Neste steg står øverst.
 * Under det ett krav per rad, og alt annet ligger ett trykk inn.
 */
export function LearningPathPage({
  attendance,
  deadlines,
  diploma,
  learningPath,
  openRow,
  openThemeId,
  practicePlan,
  view,
}: Readonly<{
  attendance: StudentAttendanceOverview | null;
  /** Frist per aktivitet, med individuell overstyring lagt inn. */
  deadlines: ReadonlyMap<string, string>;
  /** Utstedt diplom. Da er alt fullført, som på Hjem. */
  diploma: DiplomaCardData | null;
  learningPath: StudentLearningPathView;
  /** Raden adressen peker på. */
  openRow: string | null;
  openThemeId: string | null;
  practicePlan: PracticePlan | null;
  /** Null når kurset ikke er Trener 1, 2 eller 3. Da vises bare pensum. */
  view: StudyPlanView | null;
}>) {
  const { courseRunId } = learningPath;
  const pensum = pensumView(learningPath);
  const step = nextStep(pensum, learningPath, view);
  const gates: readonly RequirementGate[] = view?.gates ?? [];
  const issued = diploma !== null;
  const doneCount = issued ? gates.length : (view?.doneCount ?? 0);
  const complete = issued || (gates.length > 0 && doneCount === gates.length);
  const pensumLeft = pensum.totalCount - pensum.completedCount;
  // «Igjen» er samlingene som ikke har vært. En samling som er holdt, men
  // ikke ført, er ikke igjen for deltakeren.
  const unrecorded =
    attendance?.sessions.filter(({ cell }) => cell.state === "unrecorded") ??
    [];
  const sessionsLeft = unrecorded.filter(({ ended }) => !ended).length;
  const sessionsUnrecorded = unrecorded.length - sessionsLeft;
  const linkedTheme = pensum.modules.find(({ id }) => id === openThemeId);
  const nextThemeId = step.kind === "pensum" ? step.moduleId : null;

  const notes: Readonly<Record<RowId, string | null>> = {
    pensum: pensumLeft > 0 ? `${pensumLeft} igjen` : null,
    practice: gates.find(({ id }) => id === "practice")?.deadline ?? null,
    attendance:
      sessionsLeft > 0
        ? `${countLabel(sessionsLeft, "samling", "samlinger")} igjen`
        : sessionsUnrecorded > 0
          ? `${sessionsUnrecorded} ikke ført ennå`
          : null,
    exams: gates.find(({ id }) => id === "exams")?.deadline ?? null,
  };

  const bodies: Readonly<Record<RowId, ReactNode>> = {
    pensum: (
      <PensumThemes
        deadlines={deadlines}
        learningPath={learningPath}
        modules={pensum.modules}
        nextId={step.kind === "pensum" ? step.activityId : null}
        openThemeId={linkedTheme?.id ?? nextThemeId}
      />
    ),
    practice: (
      <>
        <PracticeBody courseRunId={courseRunId} plan={practicePlan} />
        <Link
          className="ds-button"
          data-variant="secondary"
          href={practiceHref(courseRunId)}
        >
          Åpne Praksis
        </Link>
      </>
    ),
    attendance: (
      <>
        <ul className={styles.details}>
          {(attendance?.sessions ?? []).map((session) => (
            <DetailRow
              done={
                session.cell.state === "present" ||
                session.cell.state === "partial"
              }
              href={sessionPageHref(session.sessionId, courseRunId)}
              key={session.sessionId}
              note={
                session.cell.state === "unrecorded"
                  ? session.dateLabel
                  : session.cell.label
              }
              title={session.title}
            />
          ))}
        </ul>
        <Link
          className="ds-button"
          data-variant="secondary"
          href={withCourseScope("/student/sessions", courseRunId)}
        >
          Åpne Samlinger
        </Link>
      </>
    ),
    exams: (
      <>
        <ul className={styles.details}>
          {(view?.exams ?? []).map((exam) => (
            <ExamRow exam={exam} key={exam.id} />
          ))}
          {/* Ikke lagt inn i kurset ennå: vis hvilke som kommer. */}
          {view?.exams.length === 0
            ? view.plan.exams.map((exam) => (
                <ExamRow
                  exam={{
                    id: exam.title,
                    title: exam.title,
                    description: exam.description,
                    done: false,
                    note: null,
                    href: null,
                  }}
                  key={exam.title}
                />
              ))
            : null}
        </ul>
        <Link
          className="ds-button"
          data-variant="secondary"
          href={withCourseScope("/student/assignments", courseRunId)}
        >
          Åpne Eksamen
        </Link>
      </>
    ),
  };

  const rows = ROWS.flatMap<{
    id: RowId;
    title: string;
    done: boolean;
    gate: RequirementGate | null;
  }>(({ id, title }) => {
    const gate = gates.find((candidate) => candidate.id === id);
    if (gate) return [{ id, title, done: issued || gate.done, gate }];
    // Uten nivå finnes ingen krav å vise, men pensumet skal kunne leses.
    return id === "pensum" && !view
      ? [
          {
            id,
            title,
            done: pensum.totalCount > 0 && pensumLeft === 0,
            gate: null,
          },
        ]
      : [];
  });

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.top}>
        <h1>Læringsløp</h1>
        {view ? (
          <p>
            <span {...svarProps("krav")}>
              <strong>{doneCount}</strong> av {gates.length}
            </span>{" "}
            krav fullført
          </p>
        ) : null}
      </header>

      {complete ? (
        <section
          aria-labelledby="ferdig-title"
          className={`${styles.next} ${styles.complete}`}
        >
          <div>
            <h2 id="ferdig-title">Alt er fullført</h2>
            <p>
              Du har fullført {view?.plan.title ?? learningPath.courseTitle}.
              Gratulerer!
            </p>
          </div>
          {diploma ? (
            <div className={styles.buttons}>
              <a
                className="ds-button"
                data-variant="secondary"
                href={diploma.downloadUrl}
              >
                Last ned <span className="nivaa-sr-only">diplom</span>
              </a>
            </div>
          ) : null}
        </section>
      ) : step.kind === "waiting" ? null : (
        <NextBox
          deadline={
            step.kind === "pensum"
              ? (deadlines.get(step.activityId) ??
                deadlines.get(itemAnchor(step.item).id) ??
                null)
              : null
          }
          learningPath={learningPath}
          step={step}
        />
      )}

      <ul aria-label="Krav" className={styles.requirements}>
        {rows.map(({ done, gate, id, title }) => (
          <Row
            done={done}
            id={id}
            key={id}
            note={notes[id]}
            open={
              !view ||
              openRow === id ||
              (id === "pensum" && Boolean(linkedTheme))
            }
            title={title}
            value={
              gate?.progress ??
              pensumProgress(pensum.completedCount, pensum.totalCount)
            }
          >
            {bodies[id]}
          </Row>
        ))}
      </ul>

      {view ? <AboutEducation plan={view.plan} /> : null}
    </main>
  );
}
