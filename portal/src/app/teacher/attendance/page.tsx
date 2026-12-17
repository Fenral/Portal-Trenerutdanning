import Link from "next/link";
import { notFound } from "next/navigation";

import { resolveTeacherCourseAccess } from "@/features/access/teacher-course";
import { matrixCell, matrixRowTotal } from "@/features/attendance/matrix";
import type { AttendanceRecord } from "@/features/attendance/percentage";
import { sortDemoParticipants } from "@/features/demo/participants";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../teacher.module.css";

import matrixStyles from "./attendance.module.css";

export const dynamic = "force-dynamic";

export default async function TeacherAttendancePage() {
  const client = await createSupabaseServerClient();
  const access = await resolveTeacherCourseAccess(client);
  if (!access.isTeacher) notFound();
  const run = access.run;

  // Samme samlingsfilter som oppmøteføringen: regulære, påkrevde samlinger.
  const sessions = run
    ? await loadCourseSessionInfos(client, run.id, new Date(), {
        attendanceTrackedOnly: true,
      })
    : [];
  const [enrollmentsResult, attendanceResult] = run
    ? await Promise.all([
        client
          .from("enrollments")
          .select("id,profile_id")
          .eq("course_run_id", run.id)
          .neq("status", "withdrawn"),
        client
          .from("attendance_records")
          .select("enrollment_id,session_id,planned_minutes,present_minutes")
          .eq("course_run_id", run.id),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  if (enrollmentsResult.error || attendanceResult.error) {
    throw new Error("TEACHER_ATTENDANCE_QUERY_FAILED");
  }

  const enrollmentRows = enrollmentsResult.data ?? [];
  const profilesResult = enrollmentRows.length
    ? await client
        .from("profiles")
        .select("id,display_name,club_name")
        .in(
          "id",
          enrollmentRows.map((row) => row.profile_id),
        )
    : { data: [], error: null };
  if (profilesResult.error) throw new Error("TEACHER_ATTENDANCE_QUERY_FAILED");
  const profileById = new Map(
    (profilesResult.data ?? []).map((profile) => [profile.id, profile]),
  );

  const recordByEnrollmentAndSession = new Map<string, AttendanceRecord>(
    (attendanceResult.data ?? []).map((record) => [
      `${record.enrollment_id}:${record.session_id}`,
      {
        plannedMinutes: record.planned_minutes,
        presentMinutes: record.present_minutes,
      },
    ]),
  );

  const rows = sortDemoParticipants(
    enrollmentRows.map((row) => {
      const profile = profileById.get(row.profile_id);
      const records = sessions.map((session) =>
        recordByEnrollmentAndSession.get(`${row.id}:${session.id}`),
      );

      return {
        enrollmentId: row.id as string,
        name: profile?.display_name ?? "Ukjent deltaker",
        club: profile?.club_name ?? "Ukjent klubb",
        cells: records.map((record) => matrixCell(record)),
        total: matrixRowTotal(records),
      };
    }),
    (row) => row.name,
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>{run?.title ?? "Kursplan"}</p>
          <h1>Oppmøte</h1>
          <p>
            Fravær føres i hele timer per samling. Totalen viser
            oppmøteprosenten mot 80&nbsp;%-kravet. Klikk på en deltaker for
            detaljer og føring.
          </p>
        </div>
        <div className={styles.queueCount}>
          <strong>{rows.length}</strong>
          <span>deltakere</span>
        </div>
      </header>

      {sessions.length === 0 || rows.length === 0 ? (
        <section aria-label="Oppmøtematrise" className={styles.queue}>
          <div className={styles.empty}>
            <h2>Ingen oppmøtedata ennå</h2>
            <p>Matrisen vises når kurset har samlinger og deltakere.</p>
          </div>
        </section>
      ) : (
        <section aria-label="Oppmøtematrise">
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
                        href={`/teacher/participants/${row.enrollmentId}`}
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
      )}
    </main>
  );
}
