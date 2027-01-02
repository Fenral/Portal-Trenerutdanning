import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { notFound } from "next/navigation";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { singleDayStart } from "@/features/attendance/absence-slots";
import { defaultAttendanceSessionId } from "@/features/attendance/batch";
import { matrixCell, matrixRowTotal } from "@/features/attendance/matrix";
import type { AttendanceRecord } from "@/features/attendance/percentage";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import { TeacherSessionTabs } from "@/features/teacher-dashboard/SectionTabs";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { CATCH_UP_NOTICES } from "../sessions/catch-up-notices";
import { SessionAttendance } from "../sessions/session-attendance";
import { SessionCatchUps } from "../sessions/session-catch-ups";
import {
  loadTeacherAttendance,
  withCatchUps,
} from "../sessions/teacher-session-data";
import styles from "../teacher.module.css";

import matrixStyles from "./attendance.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Oppmøte"),
};

const NOTICES: Readonly<Record<string, { text: string; error?: boolean }>> = {
  ...CATCH_UP_NOTICES,
  "attendance-saved": { text: "Oppmøtet er lagret." },
  "attendance-partial": {
    text: "Noe av oppmøtet ble ikke lagret. Kontroller radene og lagre på nytt.",
    error: true,
  },
  "attendance-error": {
    text: "Oppmøtet kunne ikke lagres. Prøv igjen.",
    error: true,
  },
  "invalid-attendance": {
    text: "Oppmøtet kunne ikke lagres. Kontroller fraværstimene.",
    error: true,
  },
};

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

/**
 * Oppmøte: velg samling og før oppmøte for alle deltakerne i én liste med
 * én lagring (laget for telefon på samlingen), med kursets oversikt under.
 */
export default async function TeacherAttendancePage({
  searchParams,
}: PageProps) {
  const query = await searchParams;
  const client = await createSupabaseServerClient();
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/attendance",
    query,
  );
  if (!access.isTeacher) notFound();
  const run = access.run;
  const now = new Date();

  // Samme samlingsfilter som oppmøtekravet: regulære, påkrevde samlinger.
  const sessions = run
    ? await loadCourseSessionInfos(client, run.id, now, {
        attendanceTrackedOnly: true,
      })
    : [];
  const attendance = run
    ? await loadTeacherAttendance(
        client,
        run.id,
        sessions.map((session) => session.id),
      )
    : null;
  const participants = attendance?.participants ?? [];

  const recordByKey = new Map<string, AttendanceRecord>(
    (attendance?.records ?? []).map((record) => [
      `${record.enrollment_id}:${record.session_id}`,
      {
        plannedMinutes: record.planned_minutes,
        presentMinutes: record.present_minutes,
      },
    ]),
  );
  const recordedBySession = new Map<string, number>();
  for (const record of attendance?.records ?? []) {
    recordedBySession.set(
      record.session_id,
      (recordedBySession.get(record.session_id) ?? 0) + 1,
    );
  }

  const requested = sessions.find((session) => session.id === query.samling);
  const selectedId =
    requested?.id ??
    defaultAttendanceSessionId(
      sessions.map((session) => ({
        id: session.id,
        startsAt: session.startsAt ?? null,
        endsAt: session.endsAt ?? null,
      })),
      now,
    );
  const selected = sessions.find((session) => session.id === selectedId);
  const sheet = selected
    ? await withCatchUps(
        client,
        selected.id,
        attendance?.participantsFor(selected.id) ?? [],
      )
    : null;
  const notice = query.notice ? NOTICES[query.notice] : undefined;

  const rows = participants.map((participant) => {
    const records = sessions.map((session) =>
      recordByKey.get(`${participant.enrollmentId}:${session.id}`),
    );
    return {
      enrollmentId: participant.enrollmentId,
      name: participant.name,
      club: participant.club ?? "Ukjent klubb",
      cells: records.map((record) => matrixCell(record)),
      total: matrixRowTotal(records),
    };
  });

  const sessionHref = (sessionId: string) =>
    withTeacherScope(`/teacher/attendance?samling=${sessionId}`, run?.id);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={matrixStyles.header}>
        <h1>Oppmøte</h1>
      </header>
      <TeacherSessionTabs active="attendance" courseRunId={run?.id} />

      {notice ? (
        <Notice tone={notice.error ? "danger" : "success"}>
          {notice.text}
        </Notice>
      ) : null}

      {sessions.length === 0 || participants.length === 0 ? (
        <p className={styles.allDone}>Ingen samlinger eller deltakere ennå.</p>
      ) : (
        <>
          <nav aria-label="Velg samling" className={matrixStyles.picker}>
            <ul>
              {sessions.map((session) => {
                const recorded = recordedBySession.get(session.id) ?? 0;
                const current = session.id === selected?.id;
                return (
                  <li key={session.id}>
                    <Link
                      aria-current={current ? "page" : undefined}
                      href={sessionHref(session.id)}
                      replace
                      scroll={false}
                    >
                      <strong>{session.title}</strong>
                      <small>{session.dateLabel}</small>
                      <small className={matrixStyles.pickerState}>
                        {recorded} av {participants.length}
                        <span className="nivaa-sr-only"> ført</span>
                      </small>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {selected && sheet ? (
            <section
              aria-labelledby="registration-title"
              className={matrixStyles.registration}
            >
              <h2 id="registration-title">
                {selected.title}
                <small>{selected.scheduleLabel}</small>
              </h2>
              <SessionAttendance
                key={selected.id}
                participants={sheet.participants}
                returnPath={sessionHref(selected.id)}
                sessionId={selected.id}
                sessionStartsAt={
                  singleDayStart(selected.startsAt, selected.endsAt) ??
                  undefined
                }
                sessionTitle={selected.title}
              />
              <SessionCatchUps
                hosts={sheet.hosts}
                missing={sheet.participants
                  .filter(
                    (participant) =>
                      !participant.hostSessionId &&
                      !(
                        participant.recorded &&
                        participant.presentMinutes >= participant.plannedMinutes
                      ),
                  )
                  .map(({ enrollmentId, name }) => ({ enrollmentId, name }))}
                key={`catch-up-${selected.id}`}
                returnPath={sessionHref(selected.id)}
                sessionId={selected.id}
              />
            </section>
          ) : null}

          <section
            aria-labelledby="overview-title"
            className={matrixStyles.overview}
          >
            <h2 id="overview-title">Oversikt</h2>
            <div
              aria-label="Oppmøtematrise, ruller horisontalt"
              className={matrixStyles.scroller}
              role="region"
              tabIndex={0}
            >
              <table className={`ds-table ${matrixStyles.matrix}`} data-hover>
                <thead>
                  <tr>
                    <th scope="col">Deltaker</th>
                    {sessions.map((session) => (
                      <th key={session.id} scope="col">
                        <Link
                          className={matrixStyles.rowLink}
                          href={withTeacherScope(
                            `/teacher/sessions/${session.id}`,
                            run?.id,
                          )}
                        >
                          {session.title}
                          <small>{session.dateLabel}</small>
                        </Link>
                      </th>
                    ))}
                    <th scope="col">Totalt</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr className="nivaa-click-row" key={row.enrollmentId}>
                      <th scope="row">
                        <Link
                          className={`nivaa-click-link ${matrixStyles.rowLink}`}
                          href={withTeacherScope(
                            `/teacher/participants/${row.enrollmentId}`,
                            run?.id,
                          )}
                        >
                          <strong>{row.name}</strong>
                          <small>{row.club}</small>
                        </Link>
                      </th>
                      {row.cells.map((cell, index) => (
                        <td
                          className={matrixStyles.cell}
                          data-state={cell.state}
                          key={sessions[index].id}
                        >
                          {cell.symbol}
                          {cell.state === "unrecorded" ? (
                            <span className="nivaa-sr-only"> {cell.label}</span>
                          ) : (
                            ` ${cell.label}`
                          )}
                        </td>
                      ))}
                      <td>
                        <span
                          className={matrixStyles.total}
                          data-tone={
                            row.total.complete
                              ? row.total.meetsRequirement
                                ? "success"
                                : "danger"
                              : undefined
                          }
                        >
                          <strong>
                            {row.total.recorded
                              ? `${row.total.percentage} %`
                              : "—"}
                          </strong>
                          <small>
                            {!row.total.recorded
                              ? "Ikke ført"
                              : !row.total.complete
                                ? `${row.total.recordedCount} av ${row.total.sessionCount}`
                                : row.total.meetsRequirement
                                  ? "Oppfylt"
                                  : "Under 80 %"}
                          </small>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
