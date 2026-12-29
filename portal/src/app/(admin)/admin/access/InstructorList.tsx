import Link from "next/link";

import { safeSearchTerm } from "@/features/access/accounts/list-people";
import type { FieldInstructor } from "@/features/courses/season";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { setInstructorLevelsAction } from "./actions";
import styles from "./page.module.css";

const LEVELS = [1, 2, 3] as const;
const SEARCH_LIMIT = 20;

type Candidate = Readonly<{
  id: string;
  display_name: string;
  club_name: string | null;
}>;

async function findPeople(query: string): Promise<readonly Candidate[]> {
  const term = safeSearchTerm(query);
  if (!term) return [];
  const { data, error } = await createSupabaseAdminClient()
    .from("profiles")
    .select("id,display_name,club_name")
    .not("normalized_email", "like", "%@anonymisert.invalid")
    .not("normalized_email", "like", "%@trenerutdanning.invalid")
    .or(
      `display_name.ilike.%${term}%,normalized_email.ilike.%${term}%,club_name.ilike.%${term}%`,
    )
    .order("display_name")
    .limit(SEARCH_LIMIT);
  if (error) throw new Error("INSTRUCTOR_SEARCH_FAILED");
  return (data ?? []) as Candidate[];
}

function LevelForm({
  person,
  levels,
  add = false,
}: Readonly<{
  person: Readonly<{ id: string; name: string; club: string | null }>;
  levels: readonly number[];
  add?: boolean;
}>) {
  return (
    <form action={setInstructorLevelsAction} className={styles.levelForm}>
      <input name="profileId" type="hidden" value={person.id} />
      <input name="mode" type="hidden" value={add ? "add" : "update"} />
      <span className={styles.person}>
        <strong>{person.name}</strong>
        {person.club ? <small>{person.club}</small> : null}
      </span>
      <fieldset className={styles.levels}>
        <legend className="nivaa-sr-only">Nivåer for {person.name}</legend>
        {LEVELS.map((level) => (
          <label className="nivaa-check" key={level}>
            <input
              className="nivaa-checkbox"
              defaultChecked={levels.includes(level)}
              name="level"
              type="checkbox"
              value={level}
            />
            <span>Trener {level}</span>
          </label>
        ))}
      </fieldset>
      <button className="nivaa-button nivaa-button--secondary" type="submit">
        {add ? "Legg til" : "Lagre"}
        <span className="nivaa-sr-only"> {person.name}</span>
      </button>
    </form>
  );
}

/**
 * Lista administrator velger kurslærere fra når et kurs settes opp, med
 * nivåene hver av dem kan holde.
 */
export async function InstructorList({
  instructors,
  personQuery,
}: Readonly<{
  instructors: readonly FieldInstructor[];
  personQuery: string;
}>) {
  const listed = new Set(instructors.map((instructor) => instructor.id));
  const found = (await findPeople(personQuery)).filter(
    (person) => !listed.has(person.id),
  );

  return (
    <section aria-labelledby="kurslaererliste" className={styles.card}>
      <h2 id="kurslaererliste">Kurslærerliste</h2>
      {instructors.length === 0 ? (
        <p className={styles.empty}>Ingen ennå.</p>
      ) : (
        <ul className={styles.personList}>
          {instructors.map((instructor) => (
            // Nøkkelen har nivåene med, så avkrysningen følger det lagrede.
            <li key={`${instructor.id}-${instructor.levels.join("")}`}>
              <LevelForm levels={instructor.levels} person={instructor} />
            </li>
          ))}
        </ul>
      )}

      <details className="nivaa-fold" open={personQuery !== ""}>
        <summary>Legg til kurslærer</summary>
        <form
          action="/admin/access#kurslaererliste"
          className={styles.grantForm}
          method="get"
          role="search"
        >
          <div className={styles.grantField}>
            <label htmlFor="instructor-search">Finn kurslærer</label>
            <input
              defaultValue={personQuery}
              id="instructor-search"
              maxLength={80}
              name="larer"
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
        {personQuery === "" ? null : found.length === 0 ? (
          <p className={styles.searchHint}>
            Ingen nye treff. Personen må finnes under{" "}
            <Link href="/admin/brukere">Brukere</Link> først.
          </p>
        ) : (
          <ul className={styles.personList}>
            {found.map((person) => (
              <li key={person.id}>
                <LevelForm
                  add
                  levels={[]}
                  person={{
                    id: person.id,
                    name: person.display_name,
                    club: person.club_name,
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
