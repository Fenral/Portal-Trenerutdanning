import { HelpPage } from "@/components/guide/HelpPage";
import { loadStudentIdentity } from "@/features/content/student-data";
import {
  COURSE_SCOPE_PARAM,
  resolveActiveCourse,
  withCourseScope,
} from "@/features/courses/my-courses";
import { ReminderSettings } from "@/features/notifications/ReminderSettings";
import { loadReminderPreference } from "@/features/notifications/reminder-preference";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: pageTitle("Hjelp"),
};

export const dynamic = "force-dynamic";

/** Sider som ikke handler om ett kurs, og derfor finnes også uten kurs. */
const ALWAYS = new Set([
  "/student",
  "/student/messages",
  "/student/certificates",
]);

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

export default async function StudentHelpPage({ searchParams }: PageProps) {
  const client = await createSupabaseServerClient();
  const [preference, identity, query] = await Promise.all([
    loadReminderPreference(client),
    loadStudentIdentity(client),
    searchParams,
  ]);
  const course = resolveActiveCourse(
    identity.courses,
    query[COURSE_SCOPE_PARAM],
  );

  // Hjelp lenker bare til sider leseren har: ingen kurssider uten kurs, og
  // ingen Eksamen på Trener 1. Lenkene beholder kurset hun står i.
  function pageHref(href: string): string | null {
    if (!course && !ALWAYS.has(href)) return null;
    if (course?.level === 1 && href === "/student/assignments") return null;
    return withCourseScope(href, course?.id);
  }

  return (
    <HelpPage
      pageHref={pageHref}
      role="student"
      settings={<ReminderSettings enabled={preference ?? true} />}
    />
  );
}
