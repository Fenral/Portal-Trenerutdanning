import { HelpPage } from "@/components/guide/HelpPage";
import { ReminderSettings } from "@/features/notifications/ReminderSettings";
import { loadReminderPreference } from "@/features/notifications/reminder-preference";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: pageTitle("Hjelp"),
};

export const dynamic = "force-dynamic";

export default async function StudentHelpPage() {
  const preference = await loadReminderPreference(
    await createSupabaseServerClient(),
  );
  return (
    <HelpPage
      role="student"
      settings={<ReminderSettings enabled={preference ?? true} />}
    />
  );
}
