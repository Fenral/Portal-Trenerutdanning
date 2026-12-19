import { createHash, timingSafeEqual } from "node:crypto";

import { processOutboxOnce } from "@/features/notifications/process-outbox";
import { createNotificationTransportFromEnvironment } from "@/features/notifications/smtp-transport";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getApplicationUrl, isDemoMode } from "@/lib/supabase/environment";

export const dynamic = "force-dynamic";

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function isAuthorizedCronRequest(
  authorizationHeader: string | null,
  secret: string,
): boolean {
  // Hash begge sider til lik lengde slik at timingSafeEqual kan brukes trygt.
  return timingSafeEqual(
    sha256(authorizationHeader ?? ""),
    sha256(`Bearer ${secret}`),
  );
}

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    // Feil høyt: en deploy uten CRON_SECRET skal synes i logger/monitorering,
    // ikke se ut som en rutefeil mens varsler stille aldri sendes.
    console.error(
      "CRON_SECRET is not configured; the notifications cron cannot run.",
    );
    return new Response("CRON_SECRET is not configured", { status: 503 });
  }

  if (!isAuthorizedCronRequest(request.headers.get("authorization"), secret)) {
    return new Response(null, { status: 401 });
  }

  // Demoen deler database med produktsiden fram til lansering. Behandlet
  // demoen køen, ville varsler fra produktsiden blitt «levert» av demoen
  // (til konsollen eller med lenker til demonettstedet). Bare produktsiden
  // sender varsler.
  if (isDemoMode()) {
    return new Response(null, { status: 204 });
  }

  const portalUrl = getApplicationUrl();
  const result = await processOutboxOnce({
    client: createSupabaseAdminClient(),
    transport: createNotificationTransportFromEnvironment(),
    activationBaseUrl: `${portalUrl}/activate`,
    portalUrl,
  });

  return Response.json(result);
}
