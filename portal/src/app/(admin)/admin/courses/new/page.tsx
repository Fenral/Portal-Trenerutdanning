import Link from "next/link";
import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadLeadOptions } from "@/features/courses/lead-options";
import { emptyCourseDraft, nextSeasonDraft } from "@/features/courses/season";
import { loadSeasonSource } from "@/features/courses/season-source";
import { loadLocationRegister } from "@/features/locations/register";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { NewCourseForm } from "./NewCourseForm";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Nytt kurs"),
};

export const dynamic = "force-dynamic";

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NewCourseRunPage({
  searchParams,
}: {
  searchParams: Promise<{ fra?: string }>;
}) {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  const parameters = await searchParams;
  const sourceId =
    parameters.fra && GUID.test(parameters.fra) ? parameters.fra : null;
  const [leads, register, source] = await Promise.all([
    loadLeadOptions(adminClient),
    loadLocationRegister(adminClient),
    sourceId ? loadSeasonSource(adminClient, sourceId) : null,
  ]);

  const initialDraft = source
    ? nextSeasonDraft(source, new Set(register.map((place) => place.name)))
    : emptyCourseDraft();
  // En kursleder som ikke lenger kan velges, skal ikke stå skjult i utkastet.
  if (!leads.some((lead) => lead.id === initialDraft.leadProfileId)) {
    initialDraft.leadProfileId = "";
  }

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href="/admin/courses">
        <BackIcon />
        Kurs
      </Link>
      <header className={styles.header}>
        <div>
          <h1>{source ? "Neste sesong" : "Nytt kurs"}</h1>
          {source ? (
            <p>
              Kopiert fra {source.title}. Samlingene er flyttet ett år fram, så
              sjekk datoene.
            </p>
          ) : null}
        </div>
      </header>

      <NewCourseForm
        currentYear={new Date().getFullYear()}
        initialDraft={initialDraft}
        leads={leads}
        locations={register.map((place) => ({
          name: place.name,
          address: place.address,
        }))}
      />
    </main>
  );
}
