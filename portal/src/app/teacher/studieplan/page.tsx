import Link from "next/link";
import { notFound } from "next/navigation";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { matrixRowTotal } from "@/features/attendance/matrix";
import type { AttendanceRecord } from "@/features/attendance/percentage";
import { loadExamOverview } from "@/features/exams/teacher-exams";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import { ChevronIcon } from "@/features/learning/icons";
import { Tick } from "@/features/learning/Tick";
import { loadPracticeRoster } from "@/features/practice/plan-data";
import {
  isExamModuleTitle,
  studyPlanFor,
} from "@/features/studieplan/study-plans";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../../student/studieplan/page.module.css";
import { loadTeacherAttendance } from "../sessions/teacher-session-data";

export const metadata = {
  title: pageTitle("Studieplan for kullet"),
};

export const dynamic = "force-dynamic";

type Gate = Readonly<{
  id: string;
  title: string;
  rule: string;
  done: boolean;
  progress: string;
  href: string;
  linkLabel: string;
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

/** «12 av 35» og hake når hele kullet er i mål. */
function ratio(count: number, total: number) {
  return { done: total > 0 && count === total, text: `${count} av ${total}` };
}

/**
 * Kurslærerens Studieplan: samme side som deltakerens (krav for godkjenning,
 * praksis, eksamen, om utdanningen), men tallene gjelder hele kullet, og
 * hvert krav lenker dit kurslæreren fører eller godkjenner det.
 * Sivert 21.12: slik skal det se ut; tidslinja trengs ikke her.
 */
export default async function TeacherStudyPlanPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/studieplan",
    await searchParams,
  );
  if (!access.isTeacher) notFound();
  const run = access.run;
  if (!run) {
    return (
      <Empty
        text="Studieplanen vises her når du er kurslærer på et kurs."
        title="Studieplanen vises her"
      />
    );
  }
  const plan = studyPlanFor(run.level);
  if (!plan) {
    return (
      <Empty
        text="Kurset er ikke knyttet til Trener 1, 2 eller 3, så det har ingen studieplan her."
        title="Ingen studieplan for dette kurset"
      />
    );
  }
  const scoped = (href: string) => withTeacherScope(href, run.id);

  const now = new Date();
  const sessions = await loadCourseSessionInfos(client, run.id, now, {
    attendanceTrackedOnly: true,
  });
  const [attendance, overview, roster, pensumCount] = await Promise.all([
    loadTeacherAttendance(
      client,
      run.id,
      sessions.map((session) => session.id),
    ),
    loadExamOverview(client, run.id),
    loadPracticeRoster(client, run.id).catch(() => []),
    loadPensumCount(client, run.id),
  ]);

  const participants = attendance.participants;
  const total = participants.length;
  const recordByKey = new Map<string, AttendanceRecord>(
    attendance.records.map((record) => [
      `${record.enrollment_id}:${record.session_id}`,
      {
        plannedMinutes: record.planned_minutes,
        presentMinutes: record.present_minutes,
      },
    ]),
  );
  const attendanceMet = participants.filter(
    (participant) =>
      matrixRowTotal(
        sessions.map((session) =>
          recordByKey.get(`${participant.enrollmentId}:${session.id}`),
        ),
      ).meetsRequirement,
  ).length;
  const sessionsRecorded = sessions.filter((session) =>
    participants.every((participant) =>
      recordByKey.has(`${participant.enrollmentId}:${session.id}`),
    ),
  ).length;

  const practiceApproved = overview.rows.filter(
    (row) => row.practice?.label === "Godkjent",
  ).length;
  const examsAllPassed = overview.rows.filter(
    (row) => row.exams.length > 0 && row.exams.every((exam) => exam.passed),
  ).length;

  const attendanceRatio = ratio(attendanceMet, total);
  const practiceRatio = ratio(practiceApproved, overview.rows.length);
  const examRatio = ratio(examsAllPassed, overview.rows.length);

  const gates: Gate[] = [
    {
      id: "attendance",
      title: "Oppmøte",
      rule: plan.authorization.attendance,
      done: attendanceRatio.done,
      progress:
        sessions.length > 0
          ? `${attendanceRatio.text} oppfyller · ${sessionsRecorded} av ${sessions.length} samlinger ført`
          : "Ingen samlinger lagt inn ennå",
      href: scoped("/teacher/attendance"),
      linkLabel: "Oppmøte",
    },
    {
      id: "pensum",
      title: "Pensum",
      rule: plan.authorization.pensum,
      done: false,
      progress: `${pensumCount} pensumaktiviteter`,
      href: scoped("/teacher/course"),
      linkLabel: "Pensum",
    },
    {
      id: "practice",
      title: "Praksis i klubb",
      rule: plan.authorization.practice,
      done: practiceRatio.done,
      progress: overview.hasPractice
        ? `${practiceRatio.text} godkjent`
        : "Praksis er ikke lagt inn i læringsløpet ennå",
      href: scoped("/teacher/practice"),
      linkLabel: "Praksis",
    },
  ];
  if (plan.authorization.exams) {
    gates.push({
      id: "exams",
      title: "Eksamener",
      rule: plan.authorization.exams,
      done: examRatio.done,
      progress:
        overview.exams.length > 0
          ? `${examRatio.text} har bestått alle`
          : "Ikke lagt inn i læringsløpet ennå",
      href: scoped("/teacher/eksamen"),
      linkLabel: "Eksamen",
    });
  }

  // Arbeidskravene er like for alle; tallene telles over hele kullet.
  const requirements = roster[0]?.plan.requirements ?? [];
  const approvedBy = (requirementId: string) =>
    roster.filter((item) =>
      item.plan.requirements.some(
        (requirement) =>
          requirement.id === requirementId && requirement.status === "approved",
      ),
    ).length;
  const chosenBy = (requirementId: string) =>
    roster.filter((item) =>
      item.plan.requirements.some(
        (requirement) => requirement.id === requirementId && requirement.chosen,
      ),
    ).length;
  const mandatory = requirements.filter((item) => item.kind === "mandatory");
  const electives = requirements.filter((item) => item.kind === "elective");
  const electivesRequired = roster[0]?.plan.electivesRequired ?? 0;

  const examPassed = (activityId: string) =>
    overview.rows.filter((row) =>
      row.exams.some((exam) => exam.activityId === activityId && exam.passed),
    ).length;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">{run.title}</p>
        <h1>Studieplan</h1>
        <p>
          {plan.title} · {plan.nifLevel}. Her ser du hva som skal til for å bli
          godkjent, og hvor langt kullet har kommet. Hvert krav lenker dit du
          fører eller godkjenner det.
        </p>
      </header>

      <section aria-labelledby="krav-title" className={styles.card}>
        <header className={styles.cardHead}>
          <h2 id="krav-title">Krav for godkjenning</h2>
          <span className={styles.count}>
            <strong>{total}</strong> {total === 1 ? "deltaker" : "deltakere"}
          </span>
        </header>
        <ol className={styles.gates}>
          {gates.map((gate) => (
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
          <Link className={styles.headLink} href={scoped("/teacher/practice")}>
            Til praksis <span aria-hidden="true">→</span>
          </Link>
        </header>
        <p className={styles.lead}>
          {plan.practice.summary} Praksiskravet er minst{" "}
          {plan.practice.minimumHours} timer, og inntil 20 % av dem kan være
          planlegging og evaluering.
        </p>

        {requirements.length > 0 ? (
          <div className={styles.reqGroups}>
            <section
              aria-labelledby="obligatorisk-title"
              className={styles.reqGroup}
              data-kind="mandatory"
            >
              <header>
                <h3 id="obligatorisk-title">Obligatorisk</h3>
                <span>Godkjent av</span>
              </header>
              <ul className={styles.reqList} role="list">
                {mandatory.map((requirement) => {
                  const count = ratio(
                    approvedBy(requirement.id),
                    roster.length,
                  );
                  return (
                    <li key={requirement.id}>
                      <Link
                        className={styles.req}
                        href={scoped("/teacher/practice")}
                      >
                        <Tick done={count.done} />
                        <span className={styles.reqCopy}>
                          <strong>
                            {requirement.title}
                            <span className={styles.reqState}>
                              {count.text}
                            </span>
                          </strong>
                          <span>{requirement.description}</span>
                        </span>
                        <ChevronIcon className={styles.chevron} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section
              aria-labelledby="valgfrie-title"
              className={styles.reqGroup}
              data-kind="elective"
            >
              <header>
                <h3 id="valgfrie-title">
                  Velg minst {electivesRequired} av {electives.length}
                </h3>
                <span>Valgt · godkjent</span>
              </header>
              <ul className={styles.reqList} role="list">
                {electives.map((requirement) => {
                  const approved = approvedBy(requirement.id);
                  return (
                    <li key={requirement.id}>
                      <Link
                        className={styles.req}
                        href={scoped("/teacher/practice")}
                      >
                        <Tick
                          done={roster.length > 0 && approved === roster.length}
                        />
                        <span className={styles.reqCopy}>
                          <strong>
                            {requirement.title}
                            <span className={styles.reqState}>
                              {chosenBy(requirement.id)} valgt · {approved}{" "}
                              godkjent
                            </span>
                          </strong>
                          <span>{requirement.description}</span>
                        </span>
                        <ChevronIcon className={styles.chevron} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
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
            <Link className={styles.headLink} href={scoped("/teacher/eksamen")}>
              Til eksamen <span aria-hidden="true">→</span>
            </Link>
          </header>
          <ul className={styles.reqList} role="list">
            {plan.exams.map((exam) => {
              const activity = overview.exams.find(
                (item) =>
                  item.title.trim().toLowerCase() ===
                  exam.title.trim().toLowerCase(),
              );
              const count = activity
                ? ratio(examPassed(activity.id), overview.rows.length)
                : null;
              return (
                <li key={exam.title}>
                  <Link
                    className={styles.req}
                    href={scoped("/teacher/eksamen")}
                  >
                    <Tick done={count?.done ?? false} />
                    <span className={styles.reqCopy}>
                      <strong>
                        {exam.title}
                        <span className={styles.reqState}>
                          {count
                            ? `${count.text} bestått`
                            : "Ikke lagt inn ennå"}
                          {exam.registeredByTeacher
                            ? " · registreres av deg"
                            : ""}
                        </span>
                      </strong>
                      <span>{exam.description}</span>
                    </span>
                    <ChevronIcon className={styles.chevron} />
                  </Link>
                </li>
              );
            })}
          </ul>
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

/** Obligatoriske aktiviteter i læringsløpet som ikke er praksis eller eksamen. */
async function loadPensumCount(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  courseRunId: string,
): Promise<number> {
  const path = await client
    .from("learning_paths")
    .select("id")
    .eq("course_run_id", courseRunId)
    .eq("status", "published")
    .limit(1)
    .maybeSingle();
  if (path.error || !path.data) return 0;
  const [modules, activities] = await Promise.all([
    client
      .from("modules")
      .select("id,title")
      .eq("learning_path_id", path.data.id),
    client
      .from("activities")
      .select("module_id,activity_type,required")
      .eq("learning_path_id", path.data.id),
  ]);
  if (modules.error || activities.error) return 0;
  const examModules = new Set(
    (modules.data ?? [])
      .filter((module) => isExamModuleTitle(module.title))
      .map((module) => module.id),
  );
  return (activities.data ?? []).filter(
    (activity) =>
      activity.required &&
      activity.activity_type !== "practice" &&
      !examModules.has(activity.module_id),
  ).length;
}
