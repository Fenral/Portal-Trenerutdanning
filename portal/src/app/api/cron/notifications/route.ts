import { processOutboxOnce } from "@/features/notifications/process-outbox";
import { createNotificationTransportFromEnvironment } from "@/features/notifications/smtp-transport";
import { rejectCronRequest } from "@/lib/cron-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getApplicationUrl, isDemoMode } from "@/lib/supabase/environment";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  // Feiler høyt uten CRON_SECRET: en deploy uten den skal synes i
  // logger/monitorering, ikke se ut som en rutefeil mens varsler stille aldri
  // sendes.
  const rejected = rejectCronRequest(request, "notifications");
  if (rejected) return rejected;

  // Demoen deler database med produktsiden fram til lansering. Behandlet
  // demoen køen, ville varsler fra produktsiden blitt «levert» av demoen
  // (til konsollen eller med lenker til demonettstedet). Bare produktsiden
  // sender varsler.
  if (isDemoMode()) {
    return new Response(null, { status: 204 });
  }

  const portalUrl = getApplicationUrl();
  const client = createSupabaseAdminClient();
  // Feiler påminnelsene, skal resten av køen likevel gå ut.
  for (const name of [
    "enqueue_automatic_reminders",
    "enqueue_login_reminders",
    "enqueue_follow_ups",
  ] as const) {
    const reminders = await client.rpc(name);
    if (reminders.error) {
      console.error("Automatic reminders failed:", reminders.error.message);
    }
  }

  const result = await processOutboxOnce({
    client,
    transport: createNotificationTransportFromEnvironment(),
    activationBaseUrl: `${portalUrl}/activate`,
    portalUrl,
  });

  return Response.json(result);
}
