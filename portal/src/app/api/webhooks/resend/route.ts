import {
  bounceRows,
  verifyWebhook,
} from "@/features/notifications/bounce-webhook";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Resend sier fra når mottakerens e-postserver avviser en e-post. Det skjer
 * etter utsendingen, så uten dette ser alt ut som levert. Settes opp i Resend
 * med hendelsene email.bounced, email.failed og email.suppressed.
 */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    return new Response("RESEND_WEBHOOK_SECRET is not configured", {
      status: 503,
    });
  }
  const body = await request.text();
  const eventId = verifyWebhook(body, request.headers, secret, new Date());
  if (!eventId) return new Response(null, { status: 401 });

  const rows = bounceRows(eventId, body);
  if (rows.length > 0) {
    // Samme melding kan komme flere ganger.
    const { error } = await createSupabaseAdminClient()
      .from("email_bounces")
      .upsert(rows, {
        onConflict: "provider_event_id",
        ignoreDuplicates: true,
      });
    if (error) return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
