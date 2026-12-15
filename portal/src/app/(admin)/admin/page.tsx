import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadAdminDashboard } from "@/features/reporting/admin-dashboard-query";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { AdminOverview } from "./AdminOverview";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Driftsoversikt"),
};

export const dynamic = "force-dynamic";

const notices: Readonly<
  Record<string, Readonly<{ text: string; ok: boolean }>>
> = {
  "task-handled": {
    text: "Oppgaven er markert som håndtert og logget i revisjonssporet.",
    ok: true,
  },
  "task-error": {
    text: "Oppgaven kunne ikke markeres som håndtert.",
    ok: false,
  },
};

export default async function AdminOverviewPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ notice?: string }> }>) {
  const [query, serverClient] = await Promise.all([
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const dashboard = await loadAdminDashboard(admin);
  const notice = query.notice ? notices[query.notice] : undefined;
  return <AdminOverview dashboard={dashboard} notice={notice} />;
}
