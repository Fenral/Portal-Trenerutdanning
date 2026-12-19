import { notFound } from "next/navigation";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { isAdministrator } from "@/features/access/require-administrator";
import { loadCourseLocations } from "@/features/locations/load-location-map";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { LocationEditor } from "./LocationEditor";
import { LocationMap } from "./LocationMap";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Kurssteder"),
};

export const dynamic = "force-dynamic";

const notices: Readonly<
  Record<string, Readonly<{ text: string; ok: boolean }>>
> = {
  "location-saved": { text: "Adressen er lagret.", ok: true },
  "location-invalid": {
    text: "Sjekk koordinatene: begge må fylles ut, med punktum eller komma.",
    ok: false,
  },
  "location-error": { text: "Adressen kunne ikke lagres.", ok: false },
  "location-denied": {
    text: "Bare administrator kan endre kurssted.",
    ok: false,
  },
};

const levelOrder = { T1: 1, T2: 2, T3: 3 } as const;

export default async function CourseLocationsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ notice?: string; kurs?: string; visning?: string }>;
}>) {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  const [courses, query] = await Promise.all([
    loadCourseLocations(adminClient),
    searchParams,
  ]);
  const notice = query.notice ? notices[query.notice] : undefined;
  const initialSelectedId =
    courses.find((course) => course.id === query.kurs)?.id ?? null;
  const sorted = [...courses].sort(
    (a, b) =>
      levelOrder[a.level] - levelOrder[b.level] ||
      (a.locationName ?? a.title).localeCompare(
        b.locationName ?? b.title,
        "nb",
      ),
  );

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Administrator · kurssteder</p>
        <h1>Kurssteder</h1>
        <p>
          Hvor kursene holdes, hvor mange som deltar, og hvor langt deltakerne
          reiser fra golfklubben sin. Trykk på et sted for å se reiseveien.
        </p>
      </header>

      {notice ? (
        <p className={styles.notice} role={notice.ok ? "status" : "alert"}>
          {notice.text}
        </p>
      ) : null}
      <ConsumeNotice />

      <LocationMap
        courses={courses}
        initialSelectedId={initialSelectedId}
        initialView={query.visning === "flyt" ? "flyt" : "steder"}
      />

      <section className={styles.addresses} aria-labelledby="adresser">
        <h2 id="adresser">Adresser</h2>
        <p className={styles.sectionLead}>
          Adressen vises på kartet og brukes til reisevei. «Finn på kart» slår
          opp koordinatene i OpenStreetMap.
        </p>
        <ol className={styles.addressList}>
          {sorted.map((course) => (
            <li key={course.id}>
              <details>
                <summary>
                  <span className={styles.levelTag}>{course.level}</span>
                  <strong>{course.locationName ?? course.title}</strong>
                  <span className={styles.addressText}>
                    {course.address ?? "Adresse mangler"}
                  </span>
                  <span className={styles.addressCount}>
                    {course.participantCount} deltakere
                  </span>
                  <span className={styles.editHint}>Endre</span>
                </summary>
                <LocationEditor
                  address={course.address}
                  courseRunId={course.id}
                  lat={course.lat}
                  lng={course.lng}
                  name={course.locationName ?? course.title}
                />
              </details>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
