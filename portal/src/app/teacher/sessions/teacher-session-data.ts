import type { SupabaseClient } from "@supabase/supabase-js";

import {
  defaultPlannedMinutes,
  plannedMinutesFor,
} from "@/features/attendance/hours";
import { sortDemoParticipants } from "@/features/demo/participants";

import type { SessionAttendanceParticipant } from "./session-attendance";
import type { CatchUpHost } from "./session-catch-ups";

const HOST_DATE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

/** Deltakerne på kurset med oppmøte per samling, til føringen. */
export async function loadTeacherAttendance(
  client: SupabaseClient,
  courseRunId: string,
  sessionIds: readonly string[],
) {
  const [enrollmentsResult, attendanceResult, sessionsResult] =
    await Promise.all([
      client
        .from("enrollments")
        .select("id,profile_id")
        .eq("course_run_id", courseRunId)
        .neq("status", "withdrawn"),
      sessionIds.length
        ? client
            .from("attendance_records")
            .select(
              "enrollment_id,session_id,planned_minutes,present_minutes,absence_note,caught_up_at",
            )
            .in("session_id", sessionIds as string[])
        : Promise.resolve({ data: [], error: null }),
      sessionIds.length
        ? client
            .from("course_sessions")
            .select("id,starts_at,ends_at,planned_minutes")
            .in("id", sessionIds as string[])
        : Promise.resolve({ data: [], error: null }),
    ]);
  if (
    enrollmentsResult.error ||
    attendanceResult.error ||
    sessionsResult.error
  ) {
    throw new Error("TEACHER_SESSIONS_QUERY_FAILED");
  }

  const enrollmentRows = (enrollmentsResult.data ?? []) as {
    id: string;
    profile_id: string;
  }[];
  const profilesResult = enrollmentRows.length
    ? await client
        .from("profiles")
        .select("id,display_name,club_name")
        .in(
          "id",
          enrollmentRows.map((row) => row.profile_id),
        )
    : { data: [], error: null };
  if (profilesResult.error) throw new Error("TEACHER_SESSIONS_QUERY_FAILED");
  const profileById = new Map(
    (
      (profilesResult.data ?? []) as {
        id: string;
        display_name: string;
        club_name: string | null;
      }[]
    ).map((profile) => [profile.id, profile]),
  );

  const participants = sortDemoParticipants(
    enrollmentRows.map((row) => ({
      enrollmentId: row.id,
      name: profileById.get(row.profile_id)?.display_name ?? "Ukjent deltaker",
      club: profileById.get(row.profile_id)?.club_name ?? null,
    })),
    (participant) => participant.name,
  );

  const records = (attendanceResult.data ?? []) as {
    enrollment_id: string;
    session_id: string;
    planned_minutes: number;
    present_minutes: number;
    absence_note: string | null;
    caught_up_at: string | null;
  }[];
  const recordByKey = new Map(
    records.map((record) => [
      `${record.enrollment_id}:${record.session_id}`,
      record,
    ]),
  );

  const plannedBySession = new Map(
    (
      (sessionsResult.data ?? []) as {
        id: string;
        starts_at: string;
        ends_at: string;
        planned_minutes: number | null;
      }[]
    ).map((session) => [session.id, plannedMinutesFor(session)]),
  );

  function participantsFor(sessionId: string): SessionAttendanceParticipant[] {
    const planned =
      plannedBySession.get(sessionId) ?? defaultPlannedMinutes(null, null);
    return participants.map((participant) => {
      const record = recordByKey.get(
        `${participant.enrollmentId}:${sessionId}`,
      );
      return {
        ...participant,
        plannedMinutes: record?.planned_minutes ?? planned,
        presentMinutes: record?.present_minutes ?? planned,
        recorded: Boolean(record),
        absenceNote: record?.absence_note ?? null,
        caughtUpAt: record?.caught_up_at ?? null,
      };
    });
  }

  return { participants, records, participantsFor };
}

type CatchUpRow = Readonly<{
  host_session_id: string;
  enrollment_id: string;
  display_name: string;
  course_title: string;
  session_title: string;
  session_id: string;
  session_starts_at: string;
  session_ends_at: string;
  host_title: string;
  is_host: boolean;
  recorded: boolean;
  planned_minutes: number | null;
  present_minutes: number | null;
  absence_note: string | null;
}>;

/**
 * Oppmøtelista for én samling: kursets egne deltakere, og de fra andre kurs
 * som tar igjen samlingen her. Begge kurslærerne ser og fører den samme
 * raden. `hosts` er samlingene på andre kurs der denne kan tas igjen.
 */
export async function withCatchUps(
  client: SupabaseClient,
  sessionId: string,
  own: readonly SessionAttendanceParticipant[],
): Promise<{
  participants: SessionAttendanceParticipant[];
  hosts: CatchUpHost[];
}> {
  const [plansResult, hostsResult] = await Promise.all([
    client.rpc("list_session_catch_ups", { target_session_ids: [sessionId] }),
    client.rpc("list_catch_up_hosts", { target_session_id: sessionId }),
  ]);
  if (plansResult.error || hostsResult.error) {
    throw new Error("TEACHER_SESSIONS_QUERY_FAILED");
  }
  const plans = (plansResult.data ?? []) as CatchUpRow[];
  const away = new Map(
    plans
      .filter((plan) => !plan.is_host)
      .map((row) => [row.enrollment_id, row]),
  );
  const guests = plans
    .filter((plan) => plan.is_host)
    .map((plan) => {
      const planned =
        plan.planned_minutes ??
        defaultPlannedMinutes(plan.session_starts_at, plan.session_ends_at);
      return {
        enrollmentId: plan.enrollment_id,
        name: plan.display_name,
        plannedMinutes: planned,
        presentMinutes: plan.present_minutes ?? planned,
        recorded: plan.recorded,
        absenceNote: plan.absence_note,
        caughtUpAt: null,
        guest: {
          sessionId: plan.session_id,
          label: `${plan.course_title}, ${plan.session_title}`,
        },
        hostSessionId: plan.host_session_id,
      };
    });

  return {
    participants: [
      ...guests,
      ...own.map((participant) => {
        const plan = away.get(participant.enrollmentId);
        return plan
          ? {
              ...participant,
              caughtUpAt: plan.host_title,
              hostSessionId: plan.host_session_id,
            }
          : participant;
      }),
    ],
    hosts: (
      (hostsResult.data ?? []) as {
        session_id: string;
        title: string;
        starts_at: string;
      }[]
    ).map((row) => ({
      id: row.session_id,
      label: `${row.title}, ${HOST_DATE.format(new Date(row.starts_at))}`,
    })),
  };
}
