import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { TeacherShell } from "@/components/shell/TeacherShell";
import { isAdministrator } from "@/features/access/require-administrator";
import { requireSignedInUser } from "@/features/access/session";
import { resolveTeacherCourseScope } from "@/features/access/teacher-course";
import { DEMO_PHASE_COOKIE, parseDemoPhase } from "@/features/demo/phase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoMode, isE2ETestMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Skallet leser kursvalget fra URL-en; ingenting her kan prerendres.
export const dynamic = "force-dynamic";

export default async function TeacherLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const client = await createSupabaseServerClient();
  const user = await requireSignedInUser(client);

  // Uten ?kurs=: kurset skallet viser når siden ikke er kursavhengig.
  const access = await resolveTeacherCourseScope(client);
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
      alsoAdministrator={await isAdministrator(
        user.id,
        createSupabaseAdminClient(),
      )}
      courses={access.runs.map((run) => ({
        id: run.id,
        title: run.title,
        level: run.level,
      }))}
      defaultCourseId={access.defaultRunId}
      demoMode={isDemoMode()}
      demoPhase={parseDemoPhase(
        (await cookies()).get(DEMO_PHASE_COOKIE)?.value,
      )}
      guideAutoStart={!isE2ETestMode()}
      userKey={access.profileId}
      userName={profileResult.data?.display_name ?? "Kurslærer"}
    >
      {children}
    </TeacherShell>
  );
}
