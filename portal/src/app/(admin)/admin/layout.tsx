import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { AdminShell } from "@/components/shell/AdminShell";
import { isCourseTeacher } from "@/features/access/other-role";
import { requireSignedInUser } from "@/features/access/session";
import { isAdministrator } from "@/features/access/require-administrator";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoMode, isE2ETestMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function displayNameFor(user: {
  email?: string;
  user_metadata: Record<string, unknown>;
}): string {
  const metadataName = user.user_metadata.full_name;

  if (typeof metadataName === "string" && metadataName.trim()) {
    return metadataName.trim();
  }

  return user.email?.split("@")[0] || "Administrator";
}

export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const serverClient = await createSupabaseServerClient();
  const user = await requireSignedInUser(serverClient);
  const adminClient = createSupabaseAdminClient();

  if (!(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  return (
    <AdminShell
      alsoTeacher={await isCourseTeacher(user.id, adminClient)}
      demoMode={isDemoMode()}
      guideAutoStart={!isE2ETestMode()}
      userKey={user.id}
      userName={displayNameFor(user)}
    >
      {children}
    </AdminShell>
  );
}
