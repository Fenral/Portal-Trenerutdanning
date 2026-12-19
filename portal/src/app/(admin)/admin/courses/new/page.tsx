import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { createCourseRunAction } from "./actions";
import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Ny kursgjennomføring"),
};

export const dynamic = "force-dynamic";

type LeadOption = Readonly<{
  id: string;
  display_name: string;
  club_name: string | null;
}>;

export default async function NewCourseRunPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  // ADM-07: nedtrekket listet hver eneste profil, også studenter. Å kunne
  // velge en student som kursleder er ikke en valgmulighet — det er en feil
  // som venter på å bli gjort. Bare profiler med en AKTIV kurslærer- eller
  // kurslederrolle er reelle kandidater.
  // I en ny portal finnes ingen kurslærere ennå (rollen gis per kurs), så
  // utdanningsansvarlige og personer som ikke er deltakere noe sted kan også
  // velges. Slik kan det første kurset opprettes.
  const [profilesResult, rolesResult, enrolledResult] = await Promise.all([
    adminClient
      .from("profiles")
      .select("id,display_name,club_name")
      .not("normalized_email", "like", "%@trenerutdanning.invalid")
      .order("display_name"),
    adminClient
      .from("role_assignments")
      .select("profile_id")
      .in("role", ["course_lead", "course_teacher", "administrator"])
      .is("revoked_at", null),
    adminClient.from("enrollments").select("profile_id"),
  ]);

  if (profilesResult.error || rolesResult.error || enrolledResult.error) {
    throw new Error("COURSE_LEAD_OPTIONS_QUERY_FAILED");
  }

  const eligible = new Set(
    (rolesResult.data ?? []).map(
      (row) => (row as { profile_id: string }).profile_id,
    ),
  );
  const enrolled = new Set(
    (enrolledResult.data ?? []).map(
      (row) => (row as { profile_id: string }).profile_id,
    ),
  );
  const leads = ((profilesResult.data ?? []) as LeadOption[]).filter(
    (profile) => eligible.has(profile.id) || !enrolled.has(profile.id),
  );
  const parameters = await searchParams;

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Administrator · nytt kurs</p>
          <h1>Ny kursgjennomføring</h1>
          <p>
            Kurset, samlingene, kurslederen og revisjonssporet opprettes samlet.
            Ingenting lagres hvis én samling er ugyldig.
          </p>
        </div>
        <Link
          className="nivaa-button nivaa-button--secondary"
          href="/admin/courses"
        >
          Tilbake til kurs
        </Link>
      </header>

      {parameters.error ? (
        <p className={styles.error} role="alert">
          Kurset ble ikke opprettet. Kontroller obligatoriske felt og datoene.
        </p>
      ) : null}

      <form action={createCourseRunAction} className={styles.form}>
        <section className={styles.section}>
          <div className={styles.sectionHeading}>
            <span>01</span>
            <div>
              <h2>Grunnopplysninger</h2>
              <p>Trinn, kullår og hvem som leder kurset.</p>
            </div>
          </div>

          <div className={styles.fieldGrid}>
            <label>
              Trinn
              <select name="template-code" required>
                <option value="T1">Trener 1</option>
                <option value="T2">Trener 2</option>
                <option value="T3">Trener 3</option>
              </select>
            </label>
            <label>
              Navn på gjennomføring
              <input name="title" placeholder="Trener 1 · Oslo GK" required />
            </label>
            <label>
              Startår
              <input
                defaultValue="2027"
                max="2100"
                min="2020"
                name="start-year"
                required
                type="number"
              />
            </label>
            <label>
              Kurssted
              <input name="location-name" placeholder="Påkrevd for Trener 1" />
            </label>
            <label>
              Kurset starter
              <input name="starts-on" required type="date" />
            </label>
            <label>
              Kurset avsluttes
              <input name="ends-on" required type="date" />
            </label>
            <label className={styles.wideField}>
              Kursleder
              <select name="lead-profile-id" required>
                <option value="">Velg kursleder</option>
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.display_name}
                    {lead.club_name ? ` · ${lead.club_name}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.checkbox}>
              <input defaultChecked name="copy-learning-path" type="checkbox" />
              Kopier læringsløpet fra det nyeste kurset på samme trinn
            </label>
          </div>
          <p>
            Finner du ikke kurslederen i lista? Legg personen til under{" "}
            <Link href="/admin/brukere">Brukere</Link> som kurslærer først.
          </p>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHeading}>
            <span>02</span>
            <div>
              <h2>Samlingsplan</h2>
              <p>Fyll minst én rad. Tomme rader blir ikke lagret.</p>
            </div>
          </div>

          <div className={styles.sessionList}>
            {Array.from({ length: 6 }, (_, index) => {
              const position = index + 1;

              return (
                <details key={position} open={position <= 2}>
                  <summary>Samling {position}</summary>
                  <div className={styles.sessionGrid}>
                    <label className={styles.wideField}>
                      Tittel
                      <input
                        name={`session-${position}-title`}
                        placeholder={`Samling ${position}`}
                      />
                    </label>
                    <label>
                      Fra dato
                      <input
                        name={`session-${position}-starts-on`}
                        type="date"
                      />
                    </label>
                    <label>
                      Fra kl.
                      <input
                        defaultValue="09:00"
                        name={`session-${position}-starts-at`}
                        type="time"
                      />
                    </label>
                    <label>
                      Til dato
                      <input name={`session-${position}-ends-on`} type="date" />
                    </label>
                    <label>
                      Til kl.
                      <input
                        defaultValue="16:00"
                        name={`session-${position}-ends-at`}
                        type="time"
                      />
                    </label>
                    <label>
                      Sted
                      <input
                        name={`session-${position}-location`}
                        placeholder="Klubb eller arena"
                      />
                    </label>
                    <label>
                      Type
                      <select name={`session-${position}-type`}>
                        <option value="regular">Ordinær samling</option>
                        <option value="youth_drive">Ungdomsdriven</option>
                      </select>
                    </label>
                    <label className={styles.checkbox}>
                      <input
                        defaultChecked
                        name={`session-${position}-required`}
                        type="checkbox"
                        value="required"
                      />
                      Obligatorisk
                    </label>
                  </div>
                </details>
              );
            })}
          </div>
        </section>

        <div className={styles.actions}>
          <button className="nivaa-button nivaa-button--primary" type="submit">
            Opprett kursgjennomføring
          </button>
          <span>Kurset opprettes som utkast.</span>
        </div>
      </form>
    </main>
  );
}
