import { HelpPage } from "@/components/guide/HelpPage";
import { resolveTeacherCourseRuns } from "@/features/access/teacher-course";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { PhoneSettings } from "./PhoneSettings";

export const metadata = {
  title: pageTitle("Hjelp"),
};

export default async function TeacherHelpPage() {
  const client = await createSupabaseServerClient();
  const { profileId } = await resolveTeacherCourseRuns(client);
  const profile = profileId
    ? await client
        .from("profiles")
        .select("phone")
        .eq("id", profileId)
        .maybeSingle()
    : null;
  if (profile?.error) throw new Error("TEACHER_PHONE_QUERY_FAILED");

  return (
    <HelpPage
      role="teacher"
      settings={
        <PhoneSettings phone={(profile?.data?.phone as string | null) ?? ""} />
      }
    />
  );
}
