import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { TeacherShell } from "@/components/shell/TeacherShell";
import { requireSignedInUser } from "@/features/access/session";
import { resolveTeacherCourseAccess } from "@/features/access/teacher-course";
import { isDemoMode, isE2ETestMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function TeacherLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const client = await createSupabaseServerClient();
  await requireSignedInUser(client);

  const access = await resolveTeacherCourseAccess(client);
  if (!access.isTeacher) notFound();

  // Læreren kan lese profilene til alle deltakerne sine, så en ufiltrert
  // `limit(1)` plukket en tilfeldig deltaker og viste navnet hennes som
  // innlogget bruker. `access.profileId` kommer nå fra `current_profile()`,
  // som svarer på «meg» også når RLS eksponerer mange rader (administrator).
  const profileResult = await client
    .from("profiles")
    .select("display_name")
    .eq("id", access.profileId)
    .maybeSingle();

  if (profileResult.error) notFound();

  return (
    <TeacherShell
      courseTitle={access.run?.title ?? "Aktivt kurs"}
      demoMode={isDemoMode()}
      guideAutoStart={!isE2ETestMode()}
      userKey={access.profileId}
      userName={profileResult.data?.display_name ?? "Kurslærer"}
    >
      {children}
    </TeacherShell>
  );
}
