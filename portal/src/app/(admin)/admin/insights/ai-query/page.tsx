import { notFound } from "next/navigation";

import { can } from "@/features/access/permissions";
import { actorRoleFor } from "@/features/admin-query/authorize";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import {
  REPORT_TYPES,
  reportDefinitions,
} from "@/features/reporting/definitions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { AiQueryPanel } from "./AiQueryPanel";
import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Datapilot"),
};

export const dynamic = "force-dynamic";

export default async function AdminAiQueryPage() {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  if (!user) notFound();

  const adminClient = createSupabaseAdminClient();
  const role = await actorRoleFor(user.id, adminClient);
  if (!role || !can(role, "admin_query.run")) notFound();

  const courses = await loadCoursePortfolio(adminClient);
  const courseOptions = courses.map((course) => ({
    id: course.id,
    label: `${course.title}${course.locationName ? ` · ${course.locationName}` : ""}`,
  }));

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <h1>Innsikt</h1>
        </div>
      </header>

      <AiQueryPanel courses={courseOptions} />

      <details className="nivaa-fold">
        <summary>
          <h2>Om tallene</h2>
        </summary>
        <ul className={styles.definitionList}>
          {REPORT_TYPES.map((type) => {
            const definition = reportDefinitions[type];
            return (
              <li key={type}>
                <strong>{definition.label}</strong>
                <span>{definition.description}</span>
              </li>
            );
          })}
        </ul>
      </details>
    </main>
  );
}
