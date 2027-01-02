import type { SupabaseClient } from "@supabase/supabase-js";

import { isTemplateRun } from "@/features/courses/move-targets";
import {
  previousLevel,
  profilesWithLevel,
  type PreviousLevel,
} from "@/features/courses/previous-level";

export const PEOPLE_PAGE_SIZE = 50;

export type PersonRow = Readonly<{
  profileId: string;
  displayName: string;
  email: string;
  clubName: string | null;
  /** Høyeste nivå fullført før portalen, registrert av administrator. */
  levelBeforePortal: PreviousLevel | null;
  login: "none" | "active" | "blocked";
  isAdministrator: boolean;
  teaches: readonly PersonCourse[];
  attends: readonly PersonCourse[];
}>;

/** Kurset en person har en rolle på. `anchor` peker på deltakeren. */
export type PersonCourse = Readonly<{
  id: string;
  title: string;
  anchor: string | null;
  /** Nivået deltakeren mangler diplom fra. Bare et varsel. */
  missingLevel: PreviousLevel | null;
}>;

export type CourseOption = Readonly<{ id: string; title: string }>;

export type PeopleRoleFilter = "" | "admin" | "kurslaerer" | "deltaker";
export type PeopleLoginFilter = "" | "aktiv" | "mangler" | "sperret";

export type PeopleFilter = Readonly<{
  query: string;
  courseRunId: string;
  role: PeopleRoleFilter;
  login: PeopleLoginFilter;
  /** 1 er første side. */
  page: number;
}>;

export type PeopleList = Readonly<{
  people: readonly PersonRow[];
  courses: readonly CourseOption[];
  /** Antall personer som passer til filteret, på alle sider. */
  total: number;
}>;

export const PEOPLE_ROLE_LABEL: Readonly<
  Record<Exclude<PeopleRoleFilter, "">, string>
> = {
  admin: "Utdanningsansvarlig",
  kurslaerer: "Kurslærer",
  deltaker: "Deltaker",
};

export const PEOPLE_LOGIN_LABEL: Readonly<
  Record<Exclude<PeopleLoginFilter, "">, string>
> = {
  aktiv: "Har innlogging",
  mangler: "Mangler innlogging",
  sperret: "Sperret",
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RawParameters = Readonly<Record<string, string | string[] | undefined>>;

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Leser filteret fra adresselinjen. Ukjente verdier ignoreres. */
export function parsePeopleFilter(parameters: RawParameters): PeopleFilter {
  const rawCourse = firstValue(parameters.kurs);
  const rawRole = firstValue(parameters.rolle);
  const rawLogin = firstValue(parameters.innlogging);
  const page = Number.parseInt(firstValue(parameters.side), 10);
  return {
    query: firstValue(parameters.q).trim().slice(0, 80),
    courseRunId: uuidPattern.test(rawCourse) ? rawCourse : "",
    role: Object.hasOwn(PEOPLE_ROLE_LABEL, rawRole)
      ? (rawRole as PeopleRoleFilter)
      : "",
    login: Object.hasOwn(PEOPLE_LOGIN_LABEL, rawLogin)
      ? (rawLogin as PeopleLoginFilter)
      : "",
    page: Number.isFinite(page) && page > 1 ? Math.min(page, 1000) : 1,
  };
}

/** Lager adressen til brukerlista med filteret, og ev. endringer i det. */
export function peopleFilterHref(
  filter: PeopleFilter,
  override: Partial<PeopleFilter> = {},
): string {
  const next = { ...filter, ...override };
  const search = new URLSearchParams();
  if (next.query) search.set("q", next.query);
  if (next.courseRunId) search.set("kurs", next.courseRunId);
  if (next.role) search.set("rolle", next.role);
  if (next.login) search.set("innlogging", next.login);
  if (next.page > 1) search.set("side", String(next.page));
  const suffix = search.toString();
  return suffix ? `/admin/brukere?${suffix}` : "/admin/brukere";
}

/** Fjerner tegn som har betydning i PostgREST-filtre (`or`, `ilike`). */
export function safeSearchTerm(raw: string): string {
  return raw
    .replace(/[%_,()*\\"]/g, " ")
    .trim()
    .slice(0, 80);
}

type AccountRow = Readonly<{ profile_id: string; is_active: boolean }>;

/** Én aktiv konto er nok til at personen kan logge inn. */
export function loginStatusByProfile(
  accounts: readonly AccountRow[],
): Map<string, "active" | "blocked"> {
  const result = new Map<string, "active" | "blocked">();
  for (const account of accounts) {
    if (account.is_active || !result.has(account.profile_id)) {
      result.set(account.profile_id, account.is_active ? "active" : "blocked");
    }
  }
  return result;
}

/**
 * Snittet av alle krav som sier «bare disse personene». `null` i lista
 * betyr at kravet ikke er i bruk; returnerer `null` når ingen krav gjelder.
 */
export function intersectIds(
  sets: readonly (ReadonlySet<string> | null)[],
): Set<string> | null {
  let result: Set<string> | null = null;
  for (const candidate of sets) {
    if (candidate === null) continue;
    const current: ReadonlySet<string> = candidate;
    const previous: Set<string> | null = result;
    result =
      previous === null
        ? new Set(current)
        : new Set([...previous].filter((id: string) => current.has(id)));
  }
  return result;
}

function assertOk(error: { message: string } | null): void {
  if (error) throw new Error(`PEOPLE_LIST_FAILED:${error.message}`);
}

function idSet(rows: readonly { profile_id: string }[] | null): Set<string> {
  return new Set((rows ?? []).map((row) => row.profile_id));
}

export async function listPeople(
  adminClient: SupabaseClient,
  filter: PeopleFilter,
): Promise<PeopleList> {
  const coursesResult = await adminClient
    .from("course_runs")
    .select("id,title,status,course_templates(code)")
    .order("start_year", { ascending: false })
    .order("title");
  assertOk(coursesResult.error);
  const allCourses = (coursesResult.data ?? []) as unknown as ReadonlyArray<
    CourseOption & {
      status: string;
      course_templates: { code: string } | null;
    }
  >;
  // Et avlyst kurs og malkursene kan ikke velges, men navnet på et avlyst kurs
  // står hos dem som var på det.
  const courses: CourseOption[] = allCourses
    .filter(
      (course) => course.status !== "cancelled" && !isTemplateRun(course.title),
    )
    .map(({ id, title }) => ({ id, title }));
  const levelBelow = new Map(
    allCourses.map((course) => [
      course.id,
      previousLevel(course.course_templates?.code ?? ""),
    ]),
  );
  const courseTitle = new Map(
    allCourses.map((course) => [course.id, course.title]),
  );

  // Hvert filter som ikke kan uttrykkes direkte på `profiles`, blir en
  // mengde profil-ID-er. Mengdene snittes før profilene hentes.
  const constraints: (Set<string> | null)[] = [];
  let excluded: Set<string> | null = null;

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
    constraints.push(
      new Set([...idSet(enrolled.data), ...idSet(assigned.data)]),
    );
  }

  if (filter.role === "deltaker") {
    const result = await adminClient
      .from("enrollments")
      .select("profile_id")
      .neq("status", "withdrawn");
    assertOk(result.error);
    constraints.push(idSet(result.data));
  } else if (filter.role) {
    const result = await adminClient
      .from("role_assignments")
      .select("profile_id")
      .in(
        "role",
        filter.role === "admin"
          ? ["administrator"]
          : ["course_teacher", "course_lead"],
      )
      .is("revoked_at", null);
    assertOk(result.error);
    constraints.push(idSet(result.data));
  }

  if (filter.login) {
    const result = await adminClient
      .from("user_accounts")
      .select("profile_id,is_active");
    assertOk(result.error);
    const status = loginStatusByProfile((result.data ?? []) as AccountRow[]);
    if (filter.login === "mangler") {
      excluded = new Set(status.keys());
    } else {
      const wanted = filter.login === "aktiv" ? "active" : "blocked";
      constraints.push(
        new Set(
          [...status].filter(([, value]) => value === wanted).map(([id]) => id),
        ),
      );
    }
  }

  const allowed = intersectIds(constraints);
  if (allowed !== null && allowed.size === 0) {
    return { people: [], courses, total: 0 };
  }

  const offset = (filter.page - 1) * PEOPLE_PAGE_SIZE;
  let profileQuery = adminClient
    .from("profiles")
    .select("id,display_name,normalized_email,club_name,level_before_portal", {
      count: "exact",
    })
    .not("normalized_email", "like", "%@anonymisert.invalid")
    // Systemprofilen som eier innholdet er ikke en person.
    .not("normalized_email", "like", "%@trenerutdanning.invalid")
    .order("display_name")
    .order("id")
    .range(offset, offset + PEOPLE_PAGE_SIZE - 1);

  const term = safeSearchTerm(filter.query);
  if (term) {
    profileQuery = profileQuery.or(
      `display_name.ilike.%${term}%,normalized_email.ilike.%${term}%,club_name.ilike.%${term}%`,
    );
  }
  if (allowed !== null) profileQuery = profileQuery.in("id", [...allowed]);
  if (excluded !== null && excluded.size > 0) {
    profileQuery = profileQuery.not("id", "in", `(${[...excluded].join(",")})`);
  }

  const profilesResult = await profileQuery;
  assertOk(profilesResult.error);
  const profiles = profilesResult.data ?? [];
  const total = profilesResult.count ?? profiles.length;
  const ids = profiles.map((profile) => profile.id as string);
  if (ids.length === 0) return { people: [], courses, total };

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
      .select("id,profile_id,course_run_id,status")
      .in("profile_id", ids)
      .neq("status", "withdrawn"),
  ]);
  assertOk(accounts.error);
  assertOk(roles.error);
  assertOk(enrollments.error);

  const loginByProfile = loginStatusByProfile(
    (accounts.data ?? []) as AccountRow[],
  );

  // Varselet gjelder dem som er på et kurs nå.
  const qualified = new Map<PreviousLevel, Set<string>>();
  for (const level of [1, 2] as const) {
    const concerned = (enrollments.data ?? [])
      .filter(
        (row) =>
          row.status === "active" &&
          levelBelow.get(row.course_run_id) === level,
      )
      .map((row) => row.profile_id as string);
    qualified.set(
      level,
      await profilesWithLevel(adminClient, [...new Set(concerned)], level),
    );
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
      levelBeforePortal: profile.level_before_portal ?? null,
      login: loginByProfile.get(profile.id) ?? "none",
      isAdministrator: ownRoles.some((role) => role.role === "administrator"),
      teaches: ownRoles
        .filter(
          (role) =>
            role.course_run_id &&
            (role.role === "course_teacher" || role.role === "course_lead"),
        )
        .map((role) => ({
          id: role.course_run_id,
          title: courseTitle.get(role.course_run_id) ?? "Ukjent kurs",
          anchor: null,
          missingLevel: null,
        })),
      attends: (enrollments.data ?? [])
        .filter((enrollment) => enrollment.profile_id === profile.id)
        .map((enrollment) => {
          const level = levelBelow.get(enrollment.course_run_id) ?? null;
          return {
            id: enrollment.course_run_id,
            title: courseTitle.get(enrollment.course_run_id) ?? "Ukjent kurs",
            anchor: `deltaker-${enrollment.id}`,
            missingLevel:
              level !== null &&
              enrollment.status === "active" &&
              !qualified.get(level)?.has(profile.id)
                ? level
                : null,
          };
        }),
    };
  });

  return { people, courses, total };
}
