import { MyCourses } from "@/features/courses/MyCourses";
import { loadMyCourses } from "@/features/courses/my-courses-data";
import { loadStudentIdentity } from "@/features/content/student-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: pageTitle("Mine kurs"),
};

export const dynamic = "force-dynamic";

/**
 * Kursvelgeren. Denne siden omdirigerer aldri videre — den er endestasjonen
 * for studenthjemmets omdirigering, og det er dét som gjør paret løkkefritt.
 */
export default async function MyCoursesPage() {
  const client = await createSupabaseServerClient();
  const identity = await loadStudentIdentity(client);
  const view = identity.profileId
    ? await loadMyCourses(client, identity.profileId)
    : { cards: [], pending: [] };

  // `[0] ?? displayName` var død kode: "".split(/\s+/) gir [""], ikke [], så
  // et tomt visningsnavn ga overskriften «Hei,» uten navn.
  const firstName =
    identity.displayName.trim().split(/\s+/)[0] || identity.displayName;

  return (
    <MyCourses
      cards={view.cards}
      firstName={firstName}
      pending={view.pending}
    />
  );
}
