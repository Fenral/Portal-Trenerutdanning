import Link from "next/link";
import { notFound } from "next/navigation";

import { resolveTeacherCourseAccess } from "@/features/access/teacher-course";
import { DEFAULT_PLANNED_MINUTES } from "@/features/attendance/hours";
import { summarizeSessionAttendance } from "@/features/attendance/session-summary";
import { loadTeacherSessionResources } from "@/features/content/student-data";
import { sortDemoParticipants } from "@/features/demo/participants";
import cardStyles from "@/features/learning/CourseSessions.module.css";
import { ResourceLinkList } from "@/features/learning/StudentResources";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import { groupSessionResources } from "@/features/learning/session-resources";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../teacher.module.css";

import { SessionAttendance } from "./session-attendance";
import sessionStyles from "./sessions.module.css";

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  searchParams: Promise<{ notice?: string }>;
}>;

export default async function TeacherSessionsPage({ searchParams }: PageProps) {
  const client = await createSupabaseServerClient();
  const [access, query] = await Promise.all([
    resolveTeacherCourseAccess(client),
    searchParams,
  ]);
  if (!access.isTeacher) notFound();
  const run = access.run;

  // Kun samlinger som kan oppmøteføres – samme filter som attendance-editoren.
  const sessions = run
    ? await loadCourseSessionInfos(client, run.id, new Date(), {
        attendanceTrackedOnly: true,
      })
    : [];
  const [enrollmentsResult, attendanceResult, resources] = run
    ? await Promise.all([
        client
          .from("enrollments")
          .select("id,profile_id")
          .eq("course_run_id", run.id)
          .neq("status", "withdrawn"),
        client
          .from("attendance_records")
          .select(
            "enrollment_id,session_id,planned_minutes,present_minutes,absence_note",
          )
          .in(
            "session_id",
            sessions.map((session) => session.id),
          ),
        loadTeacherSessionResources(client, run.id),
      ])
    : [{ data: [], error: null }, { data: [], error: null }, []];
  if (enrollmentsResult.error || attendanceResult.error) {
    throw new Error("TEACHER_SESSIONS_QUERY_FAILED");
  }

  const enrollmentRows = enrollmentsResult.data ?? [];
  const profilesResult = enrollmentRows.length
    ? await client
        .from("profiles")
        .select("id,display_name")
        .in(
          "id",
          enrollmentRows.map((row) => row.profile_id),
        )
    : { data: [], error: null };
  if (profilesResult.error) throw new Error("TEACHER_SESSIONS_QUERY_FAILED");
  const nameByProfile = new Map(
    (profilesResult.data ?? []).map((profile) => [
      profile.id,
      profile.display_name as string,
    ]),
  );
  const participants = sortDemoParticipants(
    enrollmentRows.map((row) => ({
      enrollmentId: row.id as string,
      name: nameByProfile.get(row.profile_id) ?? "Ukjent deltaker",
    })),
    (participant) => participant.name,
  );

  const attendanceRows = attendanceResult.data ?? [];
  const recordByEnrollmentAndSession = new Map(
    attendanceRows.map((record) => [
      `${record.enrollment_id}:${record.session_id}`,
      record,
    ]),
  );
  const summaries = summarizeSessionAttendance(
    attendanceRows.map((record) => ({
      sessionId: record.session_id,
      plannedMinutes: record.planned_minutes,
      presentMinutes: record.present_minutes,
    })),
  );
  const grouped = groupSessionResources(sessions, resources);

  const notice = query.notice;
  const noticeText =
    notice === "attendance-saved"
      ? "✓ Oppmøtet er lagret."
      : notice === "attendance-error" || notice === "invalid-attendance"
        ? "✕ Oppmøtet kunne ikke lagres. Kontroller fraværstimene."
        : null;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>{run?.title ?? "Kursplan"}</p>
          <h1>Samlinger</h1>
          <p>
            Tid, sted og filer for hver samling. Oppmøte kan føres direkte på
            samlingen eller fra deltakerlisten.
          </p>
        </div>
        <div className={styles.queueCount}>
          <strong>{sessions.length}</strong>
          <span>samlinger</span>
        </div>
      </header>

      {noticeText ? (
        <p
          className={sessionStyles.notice}
          role={notice === "attendance-saved" ? "status" : "alert"}
        >
          {noticeText}
        </p>
      ) : null}

      {sessions.length === 0 ? (
        <section className={styles.queue} aria-label="Samlinger">
          <div className={styles.empty}>
            <h2>Ingen samlinger er lagt inn ennå</h2>
            <p>Samlingene vises her når kursplanen er klar.</p>
          </div>
        </section>
      ) : (
        <div className={styles.cards}>
          {grouped.sessions.map(({ session, resources: sessionResources }) => {
            const summary = summaries.get(session.id);
            const presentations = sessionResources.filter(
              (resource) => resource.audience === "teachers",
            );
            const memberFiles = sessionResources.filter(
              (resource) => resource.audience === "course_members",
            );
            const sessionParticipants = participants.map((participant) => {
              const record = recordByEnrollmentAndSession.get(
                `${participant.enrollmentId}:${session.id}`,
              );
              return {
                ...participant,
                plannedMinutes:
                  record?.planned_minutes ?? DEFAULT_PLANNED_MINUTES,
                presentMinutes:
                  record?.present_minutes ?? DEFAULT_PLANNED_MINUTES,
                recorded: Boolean(record),
                absenceNote: record?.absence_note ?? null,
              };
            });

            return (
              <section
                aria-labelledby={`session-title-${session.id}`}
                className={cardStyles.card}
                key={session.id}
              >
                <header className={cardStyles.head}>
                  <div className={cardStyles.copy}>
                    <h2 id={`session-title-${session.id}`}>{session.title}</h2>
                  </div>
                  <div className={cardStyles.meta}>
                    <span>{session.scheduleLabel}</span>
                    <small>
                      {session.locationText ?? "Sted ikke fastsatt"}
                    </small>
                  </div>
                </header>
                <p className={styles.sessionSummary}>
                  {summary
                    ? `✓ Oppmøte ført for ${summary.registered} av ${participants.length} deltakere · ${summary.withAbsence} med fravær`
                    : "◇ Oppmøte er ikke registrert ennå."}
                </p>
                {presentations.length || memberFiles.length ? (
                  <div className={sessionStyles.fileGroups}>
                    {presentations.length ? (
                      <div className={sessionStyles.fileGroup}>
                        <h3>Presentasjoner for kurslærer</h3>
                        <ResourceLinkList resources={presentations} />
                      </div>
                    ) : null}
                    {memberFiles.length ? (
                      <div className={sessionStyles.fileGroup}>
                        <h3>Filer delt med deltakerne</h3>
                        <ResourceLinkList resources={memberFiles} />
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className={cardStyles.noFiles}>
                    Ingen filer er publisert til samlingen ennå.
                  </p>
                )}
                <Link className={styles.cardLink} href="/teacher/participants">
                  Åpne deltakerlisten →
                </Link>
                <SessionAttendance
                  participants={sessionParticipants}
                  sessionId={session.id}
                  sessionStartsAt={session.startsAt}
                  sessionTitle={session.title}
                />
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
