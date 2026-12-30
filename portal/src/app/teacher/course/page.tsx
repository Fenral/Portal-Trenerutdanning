import { notFound } from "next/navigation";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { ContentDocumentDraft } from "@/features/content/document-schema";
import { ContentRenderer } from "@/features/learning/ContentRenderer";
import { ChevronIcon, ExternalIcon } from "@/features/learning/icons";
import { isPensumType } from "@/features/learning/pensum";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../teacher.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Pensum for kullet"),
};

export const dynamic = "force-dynamic";

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`TEACHER_COURSE_QUERY_FAILED:${error.message}`);
}

export default async function TeacherCoursePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  // Server-autorisasjon: kun kurslærer/kursleder ser lesevisningen, og kun
  // for en kjøring de har rolle på (via run eller mal).
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/course",
    query,
  );
  if (!access.isTeacher || !access.run) notFound();
  const run = access.run;

  const pathResult = await client
    .from("learning_paths")
    .select("id")
    .eq("course_run_id", run.id)
    .eq("status", "published")
    .limit(1)
    .maybeSingle();
  assertNoQueryError(pathResult.error);

  const [modulesResult, activitiesResult, bindingsResult] = pathResult.data
    ? await Promise.all([
        client
          .from("modules")
          .select("id,title,sort_order")
          .eq("learning_path_id", pathResult.data.id)
          .order("sort_order"),
        client
          .from("activities")
          .select(
            "id,module_id,title,activity_type,required,sort_order,content_item_id,external_url",
          )
          .eq("learning_path_id", pathResult.data.id)
          .order("sort_order"),
        client
          .from("course_content_bindings")
          .select("content_item_id,content_revision_id")
          .eq("course_run_id", run.id),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
      ];
  assertNoQueryError(modulesResult.error);
  assertNoQueryError(activitiesResult.error);
  assertNoQueryError(bindingsResult.error);

  const revisionIdByItem = new Map(
    (bindingsResult.data ?? []).map((binding) => [
      binding.content_item_id,
      binding.content_revision_id,
    ]),
  );
  const revisionIds = [...new Set(revisionIdByItem.values())];
  const revisionsResult = revisionIds.length
    ? await client
        .from("content_revisions")
        .select("id,document")
        .in("id", revisionIds)
    : { data: [], error: null };
  assertNoQueryError(revisionsResult.error);
  // Samme tolerante schema som studentflaten (student-data.ts): grandfathered
  // publisert innhold uten teksting skal ikke felle HELE kurssiden for
  // læreren mens studenten ser den fint. Publiseringsporten er fortsatt
  // streng — dette gjelder kun visning.
  const documentByRevision = new Map(
    (revisionsResult.data ?? []).map((revision) => [
      revision.id,
      ContentDocumentDraft.parse(revision.document),
    ]),
  );

  // Samme regel som deltakerens Pensum: praksis og eksamen har egne sider.
  const activities = (activitiesResult.data ?? []).filter((activity) =>
    isPensumType(activity.activity_type),
  );
  const modules = (modulesResult.data ?? []).filter((module) =>
    activities.some((activity) => activity.module_id === module.id),
  );

  const allOptional = (moduleId: string) =>
    activities.every(
      (activity) => activity.module_id !== moduleId || !activity.required,
    );

  const mixed = (moduleId: string) =>
    !allOptional(moduleId) &&
    activities.some(
      (activity) => activity.module_id === moduleId && !activity.required,
    );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <h1 className={styles.title}>Pensum</h1>

      {modules.length === 0 ? (
        <p className={styles.allDone}>Ikke publisert ennå.</p>
      ) : (
        <div className={styles.modules}>
          {modules.map((learningModule) => (
            <section
              aria-labelledby={`module-title-${learningModule.id}`}
              className={styles.module}
              key={learningModule.id}
            >
              <h2 id={`module-title-${learningModule.id}`}>
                {learningModule.title}
                {/* Er hele temaet valgfritt, står det én gang, ikke per rad. */}
                {allOptional(learningModule.id) ? (
                  <small> valgfritt</small>
                ) : null}
              </h2>
              <ol>
                {activities
                  .filter(
                    (activity) => activity.module_id === learningModule.id,
                  )
                  .map((activity) => {
                    const revisionId = activity.content_item_id
                      ? revisionIdByItem.get(activity.content_item_id)
                      : undefined;
                    const document = revisionId
                      ? documentByRevision.get(revisionId)
                      : undefined;
                    const title = (
                      <>
                        <span>{activity.title}</span>
                        {/* Bare det som kreves merkes; resten er valgfritt. */}
                        {mixed(learningModule.id) ? (
                          activity.required ? (
                            <small>Krav</small>
                          ) : (
                            <span className="nivaa-sr-only"> valgfri</span>
                          )
                        ) : null}
                      </>
                    );

                    return (
                      <li id={activity.id} key={activity.id}>
                        {document ? (
                          <details open={query.aktivitet === activity.id}>
                            <summary className={styles.activityRow}>
                              {title}
                              <ChevronIcon className={styles.arrow} />
                            </summary>
                            <div className={styles.activityBody}>
                              <ContentRenderer
                                document={document}
                                hidePrimaryHeading={false}
                              />
                            </div>
                          </details>
                        ) : activity.external_url ? (
                          <a
                            className={styles.activityRow}
                            href={activity.external_url}
                            rel="noreferrer"
                            target="_blank"
                          >
                            {title}
                            <span className="nivaa-sr-only">
                              {" "}
                              (åpnes i ny fane)
                            </span>
                            <ExternalIcon className={styles.arrow} />
                          </a>
                        ) : (
                          <div className={styles.activityRow}>{title}</div>
                        )}
                      </li>
                    );
                  })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
