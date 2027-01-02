import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { osloToday } from "@/features/announcements/announcements";
import { isTemplateRun } from "@/features/courses/move-targets";
import { BackIcon } from "@/features/learning/icons";
import { loadLocationRegister } from "@/features/locations/register";
import { pageTitle } from "@/lib/brand";

import { countLabel } from "@/lib/plural";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import courseStyles from "../page.module.css";
import { CancelCourse, CourseForm } from "./CourseForms";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Rediger kurs"),
};

/** Navn og kurssted for ett kurs, og avlysning av hele kurset. */
export default async function EditCoursePage({
  params,
}: Readonly<{ params: Promise<{ courseRunId: string }> }>) {
  const [{ courseRunId }, client] = await Promise.all([
    params,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const course = await admin
    .from("course_runs")
    .select("id,title,location_name,ends_on,status,course_templates(code)")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) notFound();
  if (course.data.status === "cancelled") {
    redirect(`/admin/courses/${courseRunId}`);
  }

  const [register, active] = await Promise.all([
    loadLocationRegister(admin),
    admin
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_run_id", courseRunId)
      .eq("status", "active"),
  ]);
  if (active.error) throw new Error("COURSE_PARTICIPANTS_QUERY_FAILED");
  const template = course.data.course_templates as unknown as {
    code: string;
  } | null;
  const canCancel =
    !isTemplateRun(course.data.title) &&
    course.data.ends_on >= osloToday(new Date());

  return (
    <main className={courseStyles.page} id="main-content" tabIndex={-1}>
      <Link
        className={courseStyles.backLink}
        href={`/admin/courses/${courseRunId}`}
      >
        <BackIcon />
        {course.data.title}
      </Link>
      <header className={courseStyles.hero}>
        <h1>Rediger</h1>
      </header>
      <CourseForm
        courseRunId={courseRunId}
        location={course.data.location_name ?? ""}
        locationRequired={template?.code === "T1"}
        locations={register.map((place) => place.name)}
        title={course.data.title}
      />
      {canCancel ? (
        <CancelCourse
          courseRunId={courseRunId}
          participants={countLabel(active.count ?? 0, "deltaker", "deltakere")}
        />
      ) : null}
    </main>
  );
}
