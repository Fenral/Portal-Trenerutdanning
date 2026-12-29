import Link from "next/link";
import { notFound } from "next/navigation";

import { safeSearchTerm } from "@/features/access/accounts/list-people";
import { isAdministrator } from "@/features/access/require-administrator";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { loadInstructors } from "@/features/courses/instructors";

import { grantCourseRoleAction, revokeCourseRoleAction } from "./actions";
import { InstructorList } from "./InstructorList";

import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Kurslærere og tilganger"),
};

export const dynamic = "force-dynamic";

const PERSON_SEARCH_LIMIT = 50;

type AssignmentRow = Readonly<{
  id: string;
  role: "course_teacher" | "course_lead" | "editor" | "administrator";
  course_run_id: string | null;
  profile_id: string;
}>;

type ProfileRow = Readonly<{
  id: string;
  display_name: string;
  club_name: string | null;
  normalized_email: string;
}>;

type RunRow = Readonly<{
  id: string;
  title: string;
  start_year: number;
  course_templates: { level: number } | { level: number }[] | null;
}>;

function levelOf(run: RunRow | undefined): number | null {
  const template = run?.course_templates;
  return (Array.isArray(template) ? template[0] : template)?.level ?? null;
}

const roleLabels: Readonly<Record<AssignmentRow["role"], string>> = {
  course_lead: "Kursleder",
  course_teacher: "Kurslærer",
  editor: "Redaktør",
  administrator: "Administrator",
};

const notices: Readonly<
  Record<string, Readonly<{ ok: boolean; text: string }>>
> = {
  "grant-ok": { ok: true, text: "Tilgangen er tildelt." },
  "grant-incomplete": {
    ok: false,
    text: "Velg både kurs, person og rolle.",
  },
  "grant-forbidden": {
    ok: false,
    text: "Du har ikke tilgang til å tildele kursroller.",
  },
  "grant-role": {
    ok: false,
    text: "Bare kurslærer og kursleder kan tildeles her.",
  },
  "grant-course": { ok: false, text: "Fant ikke kurset." },
  "grant-profile": {
    ok: false,
    text: "Fant ikke personen, eller personen er anonymisert.",
  },
  "grant-error": { ok: false, text: "Tilgangen ble ikke tildelt. Prøv igjen." },
  "instructor-ok": { ok: true, text: "Kurslærerlista er oppdatert." },
  "instructor-removed": {
    ok: true,
    text: "Personen er tatt av kurslærerlista. Tilgang til kurs er uendret.",
  },
  "instructor-incomplete": {
    ok: false,
    text: "Velg en person og minst ett nivå.",
  },
  "instructor-error": {
    ok: false,
    text: "Kurslærerlista ble ikke endret. Prøv igjen.",
  },
  "revoke-ok": { ok: true, text: "Tilgangen er fjernet." },
  "revoke-confirm": {
    ok: false,
    text: "Kryss av for at du vil fjerne tilgangen.",
  },
  "revoke-error": {
    ok: false,
    text: "Tilgangen ble ikke fjernet. Prøv igjen.",
  },
};

export default async function AdminAccessPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{
    notice?: string;
    kurs?: string;
    person?: string;
    larer?: string;
  }>;
}>) {
  const [serverClient, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  const personQuery = (query.person ?? "").trim().slice(0, 80);
  const personTerm = safeSearchTerm(personQuery);

  const [assignmentsResult, runsResult, instructors] = await Promise.all([
    adminClient
      .from("role_assignments")
      .select("id,role,course_run_id,profile_id")
      .neq("role", "student")
      .is("revoked_at", null),
    adminClient
      .from("course_runs")
      .select("id,title,start_year,course_templates(level)")
      .order("start_year")
      .order("title"),
    loadInstructors(adminClient),
  ]);

  for (const result of [assignmentsResult, runsResult]) {
    if (result.error) throw new Error("ACCESS_OVERVIEW_QUERY_FAILED");
  }

  const assignments = (assignmentsResult.data ?? []) as AssignmentRow[];
  const staffIds = [
    ...new Set(assignments.map((assignment) => assignment.profile_id)),
  ];

  // Siden henter bare personene den viser: de som har en rolle, og treff på
  // søket i «Gi tilgang». Hele personlista ble for tung å sende hver gang.
  const profileColumns = "id,display_name,club_name,normalized_email";
  const [staffResult, candidatesResult] = await Promise.all([
    staffIds.length > 0
      ? adminClient.from("profiles").select(profileColumns).in("id", staffIds)
      : Promise.resolve({ data: [], error: null }),
    personTerm
      ? adminClient
          .from("profiles")
          .select(profileColumns)
          .not("normalized_email", "like", "%@anonymisert.invalid")
          .not("normalized_email", "like", "%@trenerutdanning.invalid")
          .or(
            `display_name.ilike.%${personTerm}%,normalized_email.ilike.%${personTerm}%,club_name.ilike.%${personTerm}%`,
          )
          .order("display_name")
          .limit(PERSON_SEARCH_LIMIT + 1)
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (staffResult.error || candidatesResult.error) {
    throw new Error("ACCESS_OVERVIEW_QUERY_FAILED");
  }

  const staffRows = (staffResult.data ?? []) as ProfileRow[];
  const profiles = new Map(staffRows.map((profile) => [profile.id, profile]));
  const runs = (runsResult.data ?? []) as RunRow[];

  const searchRows = candidatesResult.data as ProfileRow[] | null;
  const tooManyCandidates =
    searchRows !== null && searchRows.length > PERSON_SEARCH_LIMIT;
  // Uten søk velges det fra kurslærerlista, på kursets nivå når det er valgt.
  const chosenLevel = levelOf(runs.find((run) => run.id === query.kurs));
  const candidates: readonly Pick<
    ProfileRow,
    "id" | "display_name" | "club_name"
  >[] =
    searchRows !== null
      ? searchRows.slice(0, PERSON_SEARCH_LIMIT)
      : instructors
          .filter(
            (instructor) =>
              chosenLevel === null || instructor.levels.includes(chosenLevel),
          )
          .map((instructor) => ({
            id: instructor.id,
            display_name: instructor.name,
            club_name: instructor.club,
          }));

  const courseRoles = ["course_lead", "course_teacher"] as const;
  const systemRoles = ["administrator", "editor"] as const;

  const byRun = new Map<string, AssignmentRow[]>();
  for (const assignment of assignments) {
    if (!assignment.course_run_id) continue;
    const list = byRun.get(assignment.course_run_id) ?? [];
    list.push(assignment);
    byRun.set(assignment.course_run_id, list);
  }

  // ADM-05: ubemannede kurs filtreres ikke bort — de er nettopp det
  // administratoren må gjøre noe med, så de sorteres først og merkes.
  const runsWithStaffing = runs.map((run) => ({
    run,
    assignments: (byRun.get(run.id) ?? []).filter((assignment) =>
      courseRoles.includes(assignment.role as (typeof courseRoles)[number]),
    ),
  }));
  const staffedRuns = runsWithStaffing.filter(
    (entry) => entry.assignments.length > 0,
  );
  const unstaffedRuns = runsWithStaffing.filter(
    (entry) => entry.assignments.length === 0,
  );

  const notice = query.notice ? notices[query.notice] : undefined;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <h1>Tilganger</h1>
        </div>
      </header>

      {notice ? (
        <p
          className={styles.notice}
          data-ok={notice.ok || undefined}
          role="status"
        >
          <span aria-hidden="true">{notice.ok ? "✓" : "⚠"}</span> {notice.text}
        </p>
      ) : null}

      <InstructorList
        instructors={instructors}
        personQuery={(query.larer ?? "").trim().slice(0, 80)}
      />

      <details
        className="nivaa-fold"
        open={Boolean(query.kurs) || personQuery !== ""}
      >
        <summary>
          <h2 id="grant-title">Gi tilgang</h2>
        </summary>
        <form
          action="/admin/access#grant-title"
          className={styles.grantForm}
          method="get"
          role="search"
        >
          {query.kurs ? (
            <input name="kurs" type="hidden" value={query.kurs} />
          ) : null}
          <div className={styles.grantField}>
            <label htmlFor="person-search">Finn person</label>
            <input
              defaultValue={personQuery}
              id="person-search"
              maxLength={80}
              name="person"
              placeholder="Navn, e-post eller klubb"
              type="search"
            />
          </div>
          <button
            className="nivaa-button nivaa-button--secondary"
            type="submit"
          >
            Søk
          </button>
        </form>
        <p className={styles.searchHint}>
          {searchRows === null
            ? chosenLevel
              ? `Personene under står på kurslærerlista for Trener ${chosenLevel}.`
              : null
            : candidates.length === 0
              ? `Ingen personer passer til «${personQuery}». Personen må finnes under Brukere først.`
              : tooManyCandidates
                ? `Viser de ${PERSON_SEARCH_LIMIT} første treffene. Skriv mer av navnet for å snevre inn.`
                : `${candidates.length} treff på «${personQuery}». Velg personen under.`}
        </p>

        <form action={grantCourseRoleAction} className={styles.grantForm}>
          <div className={styles.grantField}>
            <label htmlFor="grant-run">Kurs</label>
            <select
              defaultValue={query.kurs ?? ""}
              id="grant-run"
              name="courseRunId"
              required
            >
              <option value="">Velg kurs</option>
              {runs.map((run) => (
                <option key={run.id} value={run.id}>
                  {run.title}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.grantField}>
            <label htmlFor="grant-profile">Person</label>
            <select
              defaultValue={candidates.length === 1 ? candidates[0]?.id : ""}
              id="grant-profile"
              name="profileId"
              required
            >
              <option value="">Velg person</option>
              {candidates.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.display_name}
                  {profile.club_name ? ` · ${profile.club_name}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.grantField}>
            <label htmlFor="grant-role">Rolle</label>
            <select defaultValue="course_teacher" id="grant-role" name="role">
              <option value="course_teacher">Kurslærer</option>
              <option value="course_lead">Kursleder</option>
            </select>
          </div>

          <button className="nivaa-button nivaa-button--primary" type="submit">
            Gi tilgang
          </button>
        </form>
      </details>

      {unstaffedRuns.length > 0 ? (
        <section aria-labelledby="missing-title" className={styles.card}>
          <h2 id="missing-title">Mangler kurslærer</h2>
          <ul className={`nivaa-row-list ${styles.missingList}`}>
            {unstaffedRuns.map(({ run }) => (
              <li key={run.id}>
                <a
                  className={`nivaa-row-button ${styles.missingRow}`}
                  href={`/admin/access?kurs=${run.id}#grant-title`}
                >
                  <strong>{run.title}</strong>
                  <span>Tildel</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="course-access-title" className={styles.card}>
        <h2 id="course-access-title">Kurslærere per kurs</h2>
        {staffedRuns.length === 0 ? (
          <p className={styles.empty}>Ingen ennå.</p>
        ) : (
          <ul className={styles.runList}>
            {staffedRuns.map(({ run, assignments: runAssignments }) => (
              <li key={run.id}>
                <h3 className="nivaa-click-row">
                  <Link
                    className="nivaa-click-link"
                    href={`/admin/courses/${run.id}`}
                  >
                    {run.title}
                  </Link>
                </h3>
                <ul className={styles.personList}>
                  {runAssignments.map((assignment) => {
                    const profile = profiles.get(assignment.profile_id);
                    if (!profile) return null;

                    return (
                      <li key={assignment.id}>
                        <span className={styles.person}>
                          <strong>{profile.display_name}</strong>
                          {profile.club_name ? (
                            <small>{profile.club_name}</small>
                          ) : null}
                        </span>
                        <span
                          className={styles.rolePill}
                          data-role={assignment.role}
                        >
                          {roleLabels[assignment.role]}
                        </span>
                        <details className={styles.revoke}>
                          <summary>
                            Fjern
                            <span className="nivaa-sr-only">
                              {" "}
                              {profile.display_name}
                            </span>
                          </summary>
                          <form
                            action={revokeCourseRoleAction}
                            className={styles.revokeForm}
                          >
                            <input
                              name="assignmentId"
                              type="hidden"
                              value={assignment.id}
                            />
                            <label
                              className={`nivaa-check ${styles.confirmCheck}`}
                            >
                              <input
                                className="nivaa-checkbox"
                                name="confirm"
                                required
                                type="checkbox"
                                value="yes"
                              />
                              <span>Bekreft</span>
                            </label>
                            <button
                              className="nivaa-button nivaa-button--quiet"
                              type="submit"
                            >
                              Fjern tilgang
                            </button>
                          </form>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="system-access-title" className={styles.card}>
        <h2 id="system-access-title">Hele portalen</h2>
        <ul className={styles.personList}>
          {systemRoles.flatMap((role) =>
            assignments
              .filter((assignment) => assignment.role === role)
              .map((assignment) => {
                const profile = profiles.get(assignment.profile_id);
                if (!profile) return null;

                return (
                  <li key={assignment.id}>
                    <span className={styles.person}>
                      <strong>{profile.display_name}</strong>
                      {profile.club_name ? (
                        <small>{profile.club_name}</small>
                      ) : null}
                    </span>
                    <span className={styles.rolePill} data-role={role}>
                      {roleLabels[role]}
                    </span>
                  </li>
                );
              }),
          )}
        </ul>
      </section>
    </main>
  );
}
