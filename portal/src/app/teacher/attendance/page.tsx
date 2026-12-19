import Link from "next/link";
import { notFound } from "next/navigation";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import {
  defaultAttendanceSessionId,
  notStartedReason,
} from "@/features/attendance/batch";
import { matrixCell, matrixRowTotal } from "@/features/attendance/matrix";
import type { AttendanceRecord } from "@/features/attendance/percentage";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { SessionAttendance } from "../sessions/session-attendance";
import { loadTeacherAttendance } from "../sessions/teacher-session-data";
import styles from "../teacher.module.css";

import matrixStyles from "./attendance.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Oppmøte"),
};

const NOTICES: Readonly<Record<string, { text: string; error?: boolean }>> = {
  "attendance-saved": { text: "✓ Oppmøtet er lagret." },
  "attendance-partial": {
    text: "✕ Noe av oppmøtet ble ikke lagret. Kontroller radene og lagre på nytt.",
    error: true,
  },
  "attendance-error": {
    text: "✕ Oppmøtet kunne ikke lagres. Prøv igjen.",
    error: true,
  },
  "invalid-attendance": {
    text: "✕ Oppmøtet kunne ikke lagres. Kontroller fraværstimene.",
    error: true,
  },
  "attendance-not-started": {
    text: "✕ Oppmøte kan først føres når samlingen har startet.",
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
        <p>
          Velg samling og før oppmøte for alle på én gang. Fravær føres i hele
          timer.
        </p>
      </header>

      {notice ? (
        <p
          className={matrixStyles.notice}
          data-tone={notice.error ? "error" : undefined}
          role={notice.error ? "alert" : "status"}
        >
          {notice.text}
        </p>
      ) : null}

      {sessions.length === 0 || participants.length === 0 ? (
        <section aria-label="Oppmøtematrise" className={styles.queue}>
          <div className={styles.empty}>
            <h2>Ingen oppmøtedata ennå</h2>
            <p>Oppmøtet kan føres når kurset har samlinger og deltakere.</p>
          </div>
        </section>
      ) : (
        <>
          <nav aria-label="Velg samling" className={matrixStyles.picker}>
            <ul>
              {sessions.map((session) => {
                const recorded = recordedBySession.get(session.id) ?? 0;
                const started = !notStartedReason(session.startsAt, now);
                const current = session.id === selected?.id;
                return (
                  <li key={session.id}>
                    <Link
                      aria-current={current ? "page" : undefined}
                      data-locked={!started || undefined}
                      href={sessionHref(session.id)}
                      replace
                      scroll={false}
                    >
                      <strong>{session.title}</strong>
                      <small>{session.dateLabel}</small>
                      <small className={matrixStyles.pickerState}>
                        {!started
                          ? "Ikke startet"
                          : recorded >= participants.length
                            ? "✓ Ført"
                            : recorded > 0
                              ? `${recorded} av ${participants.length} ført`
                              : "Ikke ført"}
                      </small>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {selected ? (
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
                notStartedReason={notStartedReason(selected.startsAt, now)}
                participants={attendance?.participantsFor(selected.id) ?? []}
                returnPath={sessionHref(selected.id)}
                sessionId={selected.id}
                sessionStartsAt={selected.startsAt}
                sessionTitle={selected.title}
              />
            </section>
          ) : null}

          <section
            aria-labelledby="overview-title"
            className={matrixStyles.overview}
          >
            <h2 id="overview-title">Oversikt for kurset</h2>
            <p>
              Totalen viser oppmøteprosenten mot 80&nbsp;%-kravet. Åpne en
              deltaker for detaljer.
            </p>
            <div
              aria-label="Oppmøtematrise, ruller horisontalt"
              className={matrixStyles.scroller}
              role="region"
              tabIndex={0}
            >
              <table className={matrixStyles.matrix}>
                <thead>
                  <tr>
                    <th scope="col">Deltaker</th>
                    {sessions.map((session) => (
                      <th key={session.id} scope="col">
                        {session.title}
                        <small>{session.dateLabel}</small>
                      </th>
                    ))}
                    <th scope="col">Totalt</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.enrollmentId}>
                      <th scope="row">
                        <Link
                          className={matrixStyles.rowLink}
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
                                ? `◇ ${row.total.recordedCount} av ${row.total.sessionCount} ført`
                                : row.total.meetsRequirement
                                  ? "✓ Oppfylt"
                                  : "✕ Under 80 %"}
                          </small>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={matrixStyles.legend}>
              — ikke ført · ✓ til stede · △ delvis fravær i timer · ✕ fraværende
              hele samlingen · ◇ totalen gjelder kun førte samlinger
            </p>
          </section>
        </>
      )}
    </main>
  );
}
