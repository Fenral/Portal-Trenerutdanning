import { cookies } from "next/headers";

import type { SupabaseClient } from "@supabase/supabase-js";

/** Lærerens valgte kursgjennomføring. Kun et hint — tilgangen avgjøres av rolle. */
export const TEACHER_RUN_COOKIE = "nivaa_teacher_run";

export type TeacherCourseRun = Readonly<{
  id: string;
  title: string;
  templateId: string;
  locationName: string | null;
  startsOn: string;
  endsOn: string;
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
    .select("id,title,template_id,location_name,starts_on,ends_on")
    .or(filters.join(","))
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
    })),
    profileId,
  };
}

/**
 * Kursgjennomføringen lærerflatene skal vise. Læreren kan velge én i
 * «Mine kurs»; valget ligger i en cookie og brukes KUN til å plukke blant
 * kjøringene rollen allerede gir. En forfalsket cookie gir derfor ingen
 * tilgang — den faller tilbake på den deterministiske førstekjøringen.
 */
export async function resolveTeacherCourseAccess(
  client: SupabaseClient,
): Promise<TeacherCourseAccess> {
  const access = await resolveTeacherCourseRuns(client);
  if (!access.isTeacher)
    return { isTeacher: false, run: null, profileId: null };

  const preferredId = (await cookies()).get(TEACHER_RUN_COOKIE)?.value;
  const run =
    access.runs.find((candidate) => candidate.id === preferredId) ??
    access.runs[0] ??
    null;

  return { isTeacher: true, run, profileId: access.profileId };
}
