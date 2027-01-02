import { notFound } from "next/navigation";

import pageStyles from "@/app/student/sessions/page.module.css";
import {
  LecturerPanel,
  NoteEditor,
  PresentationPanel,
  ProgramAddForm,
  ProgramItemEditor,
} from "@/app/teacher/sessions/editors";
import { SESSION_NOTICES } from "@/app/teacher/sessions/session-notices";
import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { Notice } from "@/components/ui/Notice";
import { isAdministrator } from "@/features/access/require-administrator";
import { loadTeacherSessionResources } from "@/features/content/student-data";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import {
  sessionNumbers,
  sessionTimings,
} from "@/features/learning/session-pages";
import { loadSessionLecturers } from "@/features/learning/session-people";
import {
  courseLevelOf,
  loadSessionPresentation,
  sessionPresentationUrl,
} from "@/features/learning/session-presentations";
import {
  groupProgramWithLinks,
  loadSessionProgram,
  sessionDays,
} from "@/features/learning/session-program";
import { groupSessionResources } from "@/features/learning/session-resources";
import {
  SessionDetail,
  type SessionDetailView,
} from "@/features/learning/StudentSessions";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Samling"),
};

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string; sessionId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

/**
 * Samlingen slik deltakerne ser den, med program, tekst, presentasjon og
 * undervisere til å redigere. Samme skjemaer som hos kurslæreren. Tid, sted
 * og timer endres på siden med alle samlingene.
 */
export default async function AdminSessionPage({
  params,
  searchParams,
}: PageProps) {
  const [{ courseRunId, sessionId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user || !(await isAdministrator(user.id, createSupabaseAdminClient()))) {
    notFound();
  }

  const now = new Date();
  const [course, sessions, resources] = await Promise.all([
    client
      .from("course_runs")
      .select("title,course_templates(code)")
      .eq("id", courseRunId)
      .maybeSingle(),
    loadCourseSessionInfos(client, courseRunId, now),
    loadTeacherSessionResources(client, courseRunId),
  ]);
  const index = sessions.findIndex((session) => session.id === sessionId);
  if (course.error || !course.data || index === -1) notFound();
  const session = sessions[index];
  const template = [course.data.course_templates].flat()[0] as
    Readonly<{ code?: unknown }> | null | undefined;
  const numbers = sessionNumbers(sessions);
  const number = numbers.get(session.id) ?? null;
  const defaultPresentation = sessionPresentationUrl(
    courseLevelOf(template?.code),
    number,
  );

  const [program, lecturers, contact, presentation, counted] =
    await Promise.all([
      loadSessionProgram(client, session.id),
      loadSessionLecturers(client, session.id),
      client
        .from("course_session_contacts")
        .select("contact")
        .eq("session_id", session.id)
        .maybeSingle(),
      loadSessionPresentation(client, session.id, defaultPresentation),
      client
        .from("course_sessions")
        .select("session_type,is_required")
        .eq("id", session.id)
        .maybeSingle(),
    ]);
  const files =
    groupSessionResources(sessions, resources).sessions.find(
      (entry) => entry.session.id === session.id,
    )?.resources ?? [];
  const days =
    session.startsAt && session.endsAt
      ? sessionDays(session.startsAt, session.endsAt)
      : [];
  const overview = `/admin/courses/${courseRunId}/samlinger`;
  const target = { sessionId: session.id, adminCourseRunId: courseRunId };
  const pager = (neighbour: (typeof sessions)[number] | undefined) =>
    neighbour
      ? { title: neighbour.title, href: `${overview}/${neighbour.id}` }
      : null;
  const notice = query.notice ? SESSION_NOTICES[query.notice] : undefined;

  const view: SessionDetailView = {
    courseTitle: course.data.title as string,
    backHref: overview,
    kicker: number ? `Samling ${number} av ${numbers.size}` : "Ungdomsdriven",
    title: session.title,
    timing: sessionTimings(sessions, now).get(session.id) ?? null,
    info: {
      scheduleLabel: session.scheduleLabel,
      locationText: session.locationText,
      contact: (contact.data?.contact as string | undefined) ?? null,
      countsTowardAttendance:
        counted.data?.session_type === "regular" &&
        Boolean(counted.data.is_required),
      attendance: null,
      note: program.note,
    },
    program: groupProgramWithLinks(program.items, files),
    fileGroups: [{ title: "Filer", files }],
    prepare: [],
    previous: pager(sessions[index - 1]),
    next: pager(sessions[index + 1]),
  };

  return (
    <main className={pageStyles.page} id="main-content" tabIndex={-1}>
      <SessionDetail
        slots={{
          notice: notice ? (
            <>
              <Notice tone={notice.error ? "danger" : "success"}>
                {notice.text}
              </Notice>
              <ConsumeNotice />
            </>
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
        }}
        view={view}
      />
    </main>
  );
}
