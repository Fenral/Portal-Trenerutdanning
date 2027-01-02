import { redirect } from "next/navigation";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  COURSE_SCOPE_PARAM,
  defaultTeacherRunId,
  resolveTeacherRunId,
  teacherScopeTarget,
} from "./teacher-scope";

export type TeacherCourseRun = Readonly<{
  id: string;
  title: string;
  templateId: string;
  locationName: string | null;
  startsOn: string;
  endsOn: string;
  /** Trener 1–3 fra kursmalen; null hvis malen mangler nivå. */
  level: number | null;
}>;

export type TeacherCourseAccess = Readonly<
  | { isTeacher: false; run: null; profileId: null }
  | { isTeacher: true; run: TeacherCourseRun | null; profileId: string }
>;

export type TeacherCourseRuns = Readonly<
  | { isTeacher: false; runs: readonly []; profileId: null }
  | { isTeacher: true; runs: readonly TeacherCourseRun[]; profileId: string }
>;

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`TEACHER_ACCESS_QUERY_FAILED:${error.message}`);
}

/**
 * Alle kursgjennomføringene innlogget bruker har lærer-/lederrolle på, i fast
 * rekkefølge: nyeste kull, deretter id. RLS begrenser role_assignments til
 * egne rader for ikke-administratorer.
 */
export async function resolveTeacherCourseRuns(
  client: SupabaseClient,
): Promise<TeacherCourseRuns> {
  // Hvem den innloggede er kommer fra definer-RPC-en, ikke fra første rad i
  // role_assignments: policyen matcher også `is_administrator()`, så for en
  // administrator var «første rad» en vilkårlig annen persons profil — og den
  // verdien ble brukt som avsender-/leseridentitet i meldingstrådene.
  const profileResult = await client.rpc("current_profile");
  assertNoQueryError(profileResult.error);
  const profileId = (
    (profileResult.data ?? []) as ReadonlyArray<{ profile_id: string }>
  )[0]?.profile_id;
  if (!profileId) return { isTeacher: false, runs: [], profileId: null };

  const roles = await client
    .from("role_assignments")
    .select("profile_id,course_run_id,course_template_id")
    .eq("profile_id", profileId)
    .in("role", ["course_teacher", "course_lead"])
    .is("revoked_at", null);
  assertNoQueryError(roles.error);

  const runIds = new Set<string>();
  const templateIds = new Set<string>();
  for (const role of roles.data ?? []) {
    if (role.course_run_id) runIds.add(role.course_run_id);
    if (role.course_template_id) templateIds.add(role.course_template_id);
  }
  if (runIds.size === 0 && templateIds.size === 0) {
    return { isTeacher: false, runs: [], profileId: null };
  }

  const filters = [
    ...(runIds.size > 0 ? [`id.in.(${[...runIds].join(",")})`] : []),
    ...(templateIds.size > 0
      ? [`template_id.in.(${[...templateIds].join(",")})`]
      : []),
  ];
  const runs = await client
    .from("course_runs")
    .select(
      "id,title,template_id,location_name,starts_on,ends_on,course_templates(level)",
    )
    .or(filters.join(","))
    .neq("status", "cancelled")
    .order("start_year", { ascending: false })
    .order("starts_on", { ascending: false })
    .order("id", { ascending: true })
    // ponytail: taket holder svaret lite; en lærer med >50 kjøringer finnes ikke.
    .limit(50);
  assertNoQueryError(runs.error);

  return {
    isTeacher: true,
    runs: (runs.data ?? []).map((run) => ({
      id: run.id,
      title: run.title,
      templateId: run.template_id,
      locationName: run.location_name,
      startsOn: run.starts_on,
      endsOn: run.ends_on,
      level: templateLevel(run.course_templates),
    })),
    profileId,
  };
}

async function loadDefaultRunId(
  client: SupabaseClient,
  runs: readonly TeacherCourseRun[],
): Promise<string | null> {
  if (runs.length <= 1) return runs[0]?.id ?? null;
  const now = new Date();
  const sessions = await client
    .from("course_sessions")
    .select("course_run_id,starts_at,ends_at")
    .in(
      "course_run_id",
      runs.map((run) => run.id),
    )
    .gte("ends_at", now.toISOString())
    .order("starts_at")
    .limit(200);
  assertNoQueryError(sessions.error);
  return defaultTeacherRunId(
    runs,
    (
      (sessions.data ?? []) as ReadonlyArray<{
        course_run_id: string;
        starts_at: string;
        ends_at: string;
      }>
    ).map((row) => ({
      courseRunId: row.course_run_id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
    })),
    now,
  );
}

export type TeacherCourseScope = Readonly<
  | { isTeacher: false; run: null; runs: readonly []; profileId: null }
  | {
      isTeacher: true;
      run: TeacherCourseRun | null;
      runs: readonly TeacherCourseRun[];
      /** Kurset læreren får uten ?kurs= (nærmeste samling). */
      defaultRunId: string | null;
      profileId: string;
    }
>;

/**
 * Kursgjennomføringen lærerflatene skal vise: kurset i ?kurs= hvis læreren
 * har rolle på det, ellers kurset med nærmeste samling. Parameteren er kun
 * et valg blant kjøringene rollen allerede gir — en forfalsket verdi gir
 * ingen tilgang, den faller tilbake på standardkurset.
 */
export async function resolveTeacherCourseScope(
  client: SupabaseClient,
  requestedRunId?: string | null,
): Promise<TeacherCourseScope> {
  const access = await resolveTeacherCourseRuns(client);
  if (!access.isTeacher) {
    return { isTeacher: false, run: null, runs: [], profileId: null };
  }
  const requested =
    requestedRunId && access.runs.some((run) => run.id === requestedRunId)
      ? requestedRunId
      : null;
  const defaultRunId = await loadDefaultRunId(client, access.runs);
  const runId = resolveTeacherRunId(access.runs, requested, defaultRunId);
  return {
    isTeacher: true,
    run: access.runs.find((run) => run.id === runId) ?? null,
    runs: access.runs,
    defaultRunId,
    profileId: access.profileId,
  };
}

/** Kort form for kode som bare trenger valgt kurs og identitet. */
export async function resolveTeacherCourseAccess(
  client: SupabaseClient,
  requestedRunId?: string | null,
): Promise<TeacherCourseAccess> {
  const scope = await resolveTeacherCourseScope(client, requestedRunId);
  if (!scope.isTeacher) return { isTeacher: false, run: null, profileId: null };
  return { isTeacher: true, run: scope.run, profileId: scope.profileId };
}

type Query = Readonly<Record<string, string | string[] | undefined>>;

function requestedFrom(query: Query): string | null {
  const value = query[COURSE_SCOPE_PARAM];
  return typeof value === "string" && value ? value : null;
}

/**
 * Kursavhengige lærersider kaller denne først. Uten ?kurs= vises
 * standardkurset, samme regel som skallet bruker, så sidefelt og innhold
 * viser samme kurs uten en ekstra omdirigering. Står det et kurs læreren
 * ikke har i ?kurs=, rettes adressen til standardkurset.
 *
 * Omdirigering bare når ?kurs= er feil: sidene har loading.tsx, så en
 * redirect() her skjer i nettleseren etter at siden har begynt å laste, og
 * en vanlig lenke til /teacher/attendance ga da to sidelastinger.
 */
export async function requireTeacherCourseScope(
  client: SupabaseClient,
  pathname: string,
  query: Query,
): Promise<TeacherCourseAccess> {
  const requested = requestedFrom(query);
  const scope = await resolveTeacherCourseScope(client, requested);
  if (!scope.isTeacher) return { isTeacher: false, run: null, profileId: null };
  if (scope.run && requested && scope.run.id !== requested) {
    redirect(teacherScopeTarget(pathname, query, scope.run.id));
  }
  return { isTeacher: true, run: scope.run, profileId: scope.profileId };
}

/**
 * Detaljsider (én samling, én deltaker, én innlevering) hører til ett kurs.
 * Står et annet kurs i ?kurs=, eller ingen, rettes URL-en til kurset siden
 * gjelder, så skallet navngir samme kurs som innholdet. Kurs læreren ikke
 * har rolle på endrer ingenting; tilgangen avgjøres av RLS som før.
 */
export async function requireTeacherRunScope(
  client: SupabaseClient,
  pathname: string,
  query: Query,
  courseRunId: string | null | undefined,
): Promise<TeacherCourseAccess> {
  const requested = requestedFrom(query);
  const access = await resolveTeacherCourseRuns(client);
  if (!access.isTeacher)
    return { isTeacher: false, run: null, profileId: null };
  const run = access.runs.find((candidate) => candidate.id === courseRunId);
  if (run && run.id !== requested) {
    redirect(teacherScopeTarget(pathname, query, run.id));
  }
  return { isTeacher: true, run: run ?? null, profileId: access.profileId };
}

/** Kurset en kursplass hører til (RLS avgjør om læreren ser den). */
export async function enrollmentCourseRunId(
  client: SupabaseClient,
  enrollmentId: string,
): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(enrollmentId)) return null;
  const result = await client
    .from("enrollments")
    .select("course_run_id")
    .eq("id", enrollmentId)
    .maybeSingle();
  assertNoQueryError(result.error);
  return (result.data?.course_run_id as string | undefined) ?? null;
}

/** Supabase gir koblingen som objekt eller liste, avhengig av typene. */
function templateLevel(
  template:
    | Readonly<{ level: number | null }>
    | ReadonlyArray<Readonly<{ level: number | null }>>
    | null,
): number | null {
  const row = Array.isArray(template) ? template[0] : template;
  return (row as { level: number | null } | undefined)?.level ?? null;
}
