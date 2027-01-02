import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadPickUpCandidates } from "@/features/courses/pick-up";
import { BackIcon } from "@/features/learning/icons";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import courseStyles from "../page.module.css";
import { PickUpForm } from "./PickUpForm";

export const metadata = {
  title: pageTitle("Hent opp"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{ params: Promise<{ courseRunId: string }> }>;

/** Deltakere fra tidligere kurs på samme nivå som sluttet eller mangler noe. */
export default async function PickUpPage({ params }: PageProps) {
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
    .select("id,title")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) notFound();
  const candidates = await loadPickUpCandidates(client, courseRunId);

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
        <h1>Hent opp</h1>
      </header>
      <PickUpForm candidates={candidates} courseRunId={courseRunId} />
    </main>
  );
}
