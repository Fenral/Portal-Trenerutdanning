import type { SupabaseClient } from "@supabase/supabase-js";

export const PEOPLE_PAGE_SIZE = 100;

export type PersonRow = Readonly<{
  profileId: string;
  displayName: string;
  email: string;
  clubName: string | null;
  login: "none" | "active" | "blocked";
  isAdministrator: boolean;
  teaches: readonly string[];
  attends: readonly string[];
}>;

export type CourseOption = Readonly<{ id: string; title: string }>;

export type PeopleList = Readonly<{
  people: readonly PersonRow[];
  courses: readonly CourseOption[];
  hasMore: boolean;
}>;

function assertOk(error: { message: string } | null): void {
  if (error) throw new Error(`PEOPLE_LIST_FAILED:${error.message}`);
}

/** Fjerner tegn som har betydning i PostgREST-filtre (`or`, `ilike`). */
function safeSearchTerm(raw: string): string {
  return raw
    .replace(/[%_,()*\\"]/g, " ")
    .trim()
    .slice(0, 80);
}

export async function listPeople(
  adminClient: SupabaseClient,
  filter: Readonly<{ query?: string; courseRunId?: string; page?: number }>,
): Promise<PeopleList> {
  const page = Math.max(0, filter.page ?? 0);

  const coursesResult = await adminClient
    .from("course_runs")
    .select("id,title")
    .order("start_year", { ascending: false })
    .order("title");
  assertOk(coursesResult.error);
  const courses = (coursesResult.data ?? []) as CourseOption[];
  const courseTitle = new Map(
    courses.map((course) => [course.id, course.title]),
  );

  let profileQuery = adminClient
    .from("profiles")
    .select("id,display_name,normalized_email,club_name")
    .not("normalized_email", "like", "%@anonymisert.invalid")
    // Systemprofilen som eier innholdet er ikke en person.
    .not("normalized_email", "like", "%@trenerutdanning.invalid")
    .order("display_name")
    .order("id")
    .range(page * PEOPLE_PAGE_SIZE, (page + 1) * PEOPLE_PAGE_SIZE);

  const term = safeSearchTerm(filter.query ?? "");
  if (term) {
    profileQuery = profileQuery.or(
      `display_name.ilike.%${term}%,normalized_email.ilike.%${term}%`,
    );
  }

  if (filter.courseRunId) {
    const [enrolled, assigned] = await Promise.all([
      adminClient
        .from("enrollments")
        .select("profile_id")
        .eq("course_run_id", filter.courseRunId),
      adminClient
        .from("role_assignments")
        .select("profile_id")
        .eq("course_run_id", filter.courseRunId)
        .is("revoked_at", null),
    ]);
    assertOk(enrolled.error);
    assertOk(assigned.error);
    const ids = [
      ...new Set(
        [...(enrolled.data ?? []), ...(assigned.data ?? [])].map(
          (row) => row.profile_id as string,
        ),
      ),
    ];
    if (ids.length === 0) return { people: [], courses, hasMore: false };
    profileQuery = profileQuery.in("id", ids);
  }

  const profilesResult = await profileQuery;
  assertOk(profilesResult.error);
  const allRows = profilesResult.data ?? [];
  const hasMore = allRows.length > PEOPLE_PAGE_SIZE;
  const profiles = allRows.slice(0, PEOPLE_PAGE_SIZE);
  const ids = profiles.map((profile) => profile.id as string);
  if (ids.length === 0) return { people: [], courses, hasMore: false };

  const [accounts, roles, enrollments] = await Promise.all([
    adminClient
      .from("user_accounts")
      .select("profile_id,is_active")
      .in("profile_id", ids),
    adminClient
      .from("role_assignments")
      .select("profile_id,role,course_run_id")
      .in("profile_id", ids)
      .is("revoked_at", null),
    adminClient
      .from("enrollments")
      .select("profile_id,course_run_id,status")
      .in("profile_id", ids)
      .neq("status", "withdrawn"),
  ]);
  assertOk(accounts.error);
  assertOk(roles.error);
  assertOk(enrollments.error);

  const loginByProfile = new Map<string, "active" | "blocked">();
  for (const account of accounts.data ?? []) {
    // Én aktiv konto er nok til at personen kan logge inn.
    if (account.is_active || !loginByProfile.has(account.profile_id)) {
      loginByProfile.set(
        account.profile_id,
        account.is_active ? "active" : "blocked",
      );
    }
  }

  const people = profiles.map((profile): PersonRow => {
    const ownRoles = (roles.data ?? []).filter(
      (role) => role.profile_id === profile.id,
    );
    return {
      profileId: profile.id,
      displayName: profile.display_name,
      email: profile.normalized_email,
      clubName: profile.club_name,
      login: loginByProfile.get(profile.id) ?? "none",
      isAdministrator: ownRoles.some((role) => role.role === "administrator"),
      teaches: ownRoles
        .filter(
          (role) =>
            role.course_run_id &&
            (role.role === "course_teacher" || role.role === "course_lead"),
        )
        .map((role) => courseTitle.get(role.course_run_id) ?? "Ukjent kurs"),
      attends: (enrollments.data ?? [])
        .filter((enrollment) => enrollment.profile_id === profile.id)
        .map(
          (enrollment) =>
            courseTitle.get(enrollment.course_run_id) ?? "Ukjent kurs",
        ),
    };
  });

  return { people, courses, hasMore };
}
