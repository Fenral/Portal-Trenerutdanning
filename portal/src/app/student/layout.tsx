import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { StudentShell } from "@/components/shell/StudentShell";
import { LiveAttendance } from "@/features/attendance/LiveAttendance";
import { requireSignedInUser } from "@/features/access/session";
import { loadStudentIdentity } from "@/features/content/student-data";
import { countUnreadMessages } from "@/features/messaging/data";
import { DEMO_PHASE_COOKIE, parseDemoPhase } from "@/features/demo/phase";
import { isDemoMode, isE2ETestMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Alt under /student er personlig data; ingenting her kan prerendres. Gjør
// det eksplisitt slik at skallet trygt kan lese kursvalget fra URL-en.
export const dynamic = "force-dynamic";

export default async function StudentLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const client = await createSupabaseServerClient();
  await requireSignedInUser(client);

  const identity = await loadStudentIdentity(client);
  const unreadMessages = await countUnreadMessages(client, identity.profileId);

  return (
    <StudentShell
      courses={identity.courses}
      demoMode={isDemoMode()}
      demoPhase={parseDemoPhase(
        (await cookies()).get(DEMO_PHASE_COOKIE)?.value,
      )}
      guideAutoStart={!isE2ETestMode()}
      unreadMessages={unreadMessages}
      userKey={identity.profileId ?? identity.displayName}
      userName={identity.displayName}
    >
      {children}
      <LiveAttendance />
    </StudentShell>
  );
}
