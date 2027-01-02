import { Notice } from "@/components/ui/Notice";
import { notFound } from "next/navigation";

import {
  requireTeacherCourseScope,
  requireTeacherRunScope,
} from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { singleDayStart } from "@/features/attendance/absence-slots";
import { summarizeSessionAttendance } from "@/features/attendance/session-summary";
import { loadTeacherSessionResources } from "@/features/content/student-data";
import {
  SessionDetail,
  type SessionDetailView,
} from "@/features/learning/StudentSessions";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import {
  SHARED_FILES_ID,
  sessionNumbers,
  sessionTimings,
} from "@/features/learning/session-pages";
import {
  groupProgramWithLinks,
  loadSessionProgram,
  sessionDays,
} from "@/features/learning/session-program";
import {
  courseLevelOf,
  loadSessionPresentation,
  sessionPresentationUrl,
} from "@/features/learning/session-presentations";
import { loadSessionLecturers } from "@/features/learning/session-people";
import { groupSessionResources } from "@/features/learning/session-resources";
import { ExternalIcon } from "@/features/learning/icons";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import pageStyles from "@/app/student/sessions/page.module.css";

import {
  LecturerPanel,
  NoteEditor,
  PresentationPanel,
  ProgramAddForm,
  ProgramItemEditor,
} from "../editors";
import editorStyles from "../editors.module.css";
import { SESSION_NOTICES } from "../session-notices";
import { SessionAttendance } from "../session-attendance";
import { SessionCatchUps } from "../session-catch-ups";
import { loadTeacherAttendance, withCatchUps } from "../teacher-session-data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Samling"),
};

type PageProps = Readonly<{
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

/**
 * Samlingssiden slik deltakerne ser den, med redigering for kurslæreren:
 * teksten i Informasjon, programmet og oppmøtet.
 */
export default async function TeacherSessionPage({
  params,
  searchParams,
}: PageProps) {
  const client = await createSupabaseServerClient();
  const [{ sessionId }, query] = await Promise.all([params, searchParams]);
  const pathname = `/teacher/sessions/${sessionId}`;
  // En samling hører til ett kurs: URL-en rettes til det kurset, så skallet
  // og siden viser det samme. «Felles for kurset» følger kursvalget.
  let access;
  if (sessionId === SHARED_FILES_ID) {
    access = await requireTeacherCourseScope(client, pathname, query);
  } else {
    const owner = await client
      .from("course_sessions")
      .select("course_run_id")
      .eq("id", sessionId)
      .maybeSingle();
    if (owner.error || !owner.data) notFound();
    access = await requireTeacherRunScope(
      client,
      pathname,
      query,
      owner.data.course_run_id as string,
    );
  }
  if (!access.isTeacher || !access.run) notFound();
  const run = access.run;

  const now = new Date();
  const [sessions, tracked, resources] = await Promise.all([
    loadCourseSessionInfos(client, run.id, now),
    loadCourseSessionInfos(client, run.id, now, {
      attendanceTrackedOnly: true,
    }),
    loadTeacherSessionResources(client, run.id),
  ]);
  const grouped = groupSessionResources(sessions, resources);
  const backHref = withTeacherScope("/teacher/sessions", run.id);

  const notice = query.notice ? SESSION_NOTICES[query.notice] : undefined;
  const noticeNode = notice ? (
    <Notice tone={notice.error ? "danger" : "success"}>{notice.text}</Notice>
  ) : null;

  const fileGroups = (files: typeof resources) => [
    {
      title: "Kurslærere",
      files: files.filter((file) => file.audience === "teachers"),
    },
    {
      title: "Deltakere",
      files: files.filter((file) => file.audience === "course_members"),
    },
  ];

  if (sessionId === SHARED_FILES_ID) {
    const view: SessionDetailView = {
      courseTitle: run.title,
      backHref,
      kicker: "Hele kurset",
      title: "Felles filer",
      timing: null,
      info: null,
      program: [],
      fileGroups: fileGroups(grouped.shared),
      prepare: [],
      previous: null,
      next: null,
    };
    return (
      <main className={pageStyles.page} id="main-content" tabIndex={-1}>
        <SessionDetail view={view} />
      </main>
    );
  }

  const index = sessions.findIndex((session) => session.id === sessionId);
  if (index === -1) notFound();
  const session = sessions[index];
  const isTracked = tracked.some((entry) => entry.id === session.id);

  const [program, attendance, template, contact, lecturers] = await Promise.all(
    [
      loadSessionProgram(client, session.id),
      isTracked ? loadTeacherAttendance(client, run.id, [session.id]) : null,
      client
        .from("course_templates")
        .select("code")
        .eq("id", run.templateId)
        .maybeSingle(),
      client
        .from("course_session_contacts")
        .select("contact")
        .eq("session_id", session.id)
        .maybeSingle(),
      loadSessionLecturers(client, session.id),
    ],
  );
  const sheet = attendance
    ? await withCatchUps(
        client,
        session.id,
        attendance.participantsFor(session.id),
      )
    : null;
  const files =
    grouped.sessions.find((entry) => entry.session.id === session.id)
      ?.resources ?? [];
  const days =
    session.startsAt && session.endsAt
      ? sessionDays(session.startsAt, session.endsAt)
      : [];
  const numbers = sessionNumbers(sessions);
  const number = numbers.get(session.id) ?? null;
  // Samme presentasjon som deltakerne finner på sin samlingsside.
  const defaultPresentation = sessionPresentationUrl(
    courseLevelOf(template.data?.code),
    number,
  );
  const presentation = await loadSessionPresentation(
    client,
    session.id,
    defaultPresentation,
  );
  const presentationUrl = presentation.url;
  const target = { sessionId: session.id };
  const previous = sessions[index - 1] ?? null;
  const next = sessions[index + 1] ?? null;
  const summary = attendance
    ? summarizeSessionAttendance(
        attendance.records.map((record) => ({
          sessionId: record.session_id,
          plannedMinutes: record.planned_minutes,
          presentMinutes: record.present_minutes,
        })),
      ).get(session.id)
    : undefined;

  const view: SessionDetailView = {
    courseTitle: run.title,
    backHref,
    kicker: number ? `Samling ${number} av ${numbers.size}` : "Ungdomsdriven",
    title: session.title,
    timing: sessionTimings(sessions, now).get(session.id) ?? null,
    info: {
      scheduleLabel: session.scheduleLabel,
      locationText: session.locationText,
      contact: (contact.data?.contact as string | undefined) ?? null,
      countsTowardAttendance: isTracked,
      attendance: null,
      note: program.note,
    },
    program: groupProgramWithLinks(program.items, files),
    fileGroups: fileGroups(files),
    prepare: [],
    previous: previous
      ? {
          title: previous.title,
          href: withTeacherScope(`/teacher/sessions/${previous.id}`, run.id),
        }
      : null,
    next: next
      ? {
          title: next.title,
          href: withTeacherScope(`/teacher/sessions/${next.id}`, run.id),
        }
      : null,
  };

  return (
    <main className={pageStyles.page} id="main-content" tabIndex={-1}>
      <SessionDetail
        slots={{
          notice: noticeNode,
          headerActions: presentationUrl ? (
            <a
              className={editorStyles.presentationButton}
              href={presentationUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              Presentasjon
              <ExternalIcon />
              <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
            </a>
          ) : null,
          noteEditor: <NoteEditor body={program.note} target={target} />,
          programItemEditor: (item) => (
            <ProgramItemEditor
              days={days}
              files={files}
              item={item}
              target={target}
            />
          ),
          programAdd: days.length ? (
            <ProgramAddForm days={days} files={files} target={target} />
          ) : null,
          side: (
            <>
              <PresentationPanel
                defaultUrl={defaultPresentation}
                presentation={presentation}
                target={target}
              />
              <LecturerPanel lecturers={lecturers} target={target} />
            </>
          ),
          attendance:
            attendance && sheet ? (
              <section
                aria-labelledby="attendance-title"
                className={editorStyles.attendancePanel}
              >
                <h2 id="attendance-title">Oppmøte</h2>
                <p>
                  {summary?.registered ?? 0} av {attendance.participants.length}
                  <span className="nivaa-sr-only"> ført</span>
                </p>
                <SessionAttendance
                  collapsible
                  participants={sheet.participants}
                  returnPath={withTeacherScope(
                    `/teacher/sessions/${session.id}`,
                    run.id,
                  )}
                  sessionId={session.id}
                  sessionStartsAt={
                    singleDayStart(session.startsAt, session.endsAt) ??
                    undefined
                  }
                  sessionTitle={session.title}
                />
                <SessionCatchUps
                  hosts={sheet.hosts}
                  missing={sheet.participants
                    .filter(
                      (participant) =>
                        !participant.hostSessionId &&
                        !(
                          participant.recorded &&
                          participant.presentMinutes >=
                            participant.plannedMinutes
                        ),
                    )
                    .map(({ enrollmentId, name }) => ({ enrollmentId, name }))}
                  returnPath={withTeacherScope(
                    `/teacher/sessions/${session.id}`,
                    run.id,
                  )}
                  sessionId={session.id}
                />
              </section>
            ) : null,
        }}
        view={view}
      />
    </main>
  );
}
