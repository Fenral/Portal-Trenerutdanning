import { createHmac, timingSafeEqual } from "node:crypto";

import { z } from "zod";

/** Meldinger eldre enn dette avvises, så en avlyttet melding ikke kan gjentas. */
const TOLERANCE_SECONDS = 5 * 60;

/**
 * Sjekker signaturen Resend setter på meldingene sine (Svix): HMAC-SHA256 over
 * `id.tidspunkt.innhold`, med den delen av hemmeligheten som står etter
 * `whsec_`. https://docs.svix.com/receiving/verifying-payloads/how-manual
 */
export function verifyWebhook(
  body: string,
  headers: Headers,
  secret: string,
  now: Date,
): string | null {
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatures = headers.get("svix-signature");
  if (!id || !timestamp || !signatures) return null;
  const age = Math.abs(now.getTime() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > TOLERANCE_SECONDS) return null;

  const expected = createHmac(
    "sha256",
    Buffer.from(secret.replace(/^whsec_/, ""), "base64"),
  )
    .update(`${id}.${timestamp}.${body}`)
    .digest();
  const valid = signatures.split(" ").some((entry) => {
    const [version, value] = entry.split(",");
    const candidate = Buffer.from(value ?? "", "base64");
    return (
      version === "v1" &&
      candidate.length === expected.length &&
      timingSafeEqual(candidate, expected)
    );
  });
  return valid ? id : null;
}

const Payload = z.object({
  type: z.enum(["email.bounced", "email.failed", "email.suppressed"]),
  created_at: z.string(),
  data: z.object({
    to: z.union([z.string(), z.array(z.string())]),
    bounce: z.object({ type: z.string().optional() }).nullish(),
  }),
});

export type BounceRow = Readonly<{
  provider_event_id: string;
  normalized_email: string;
  reason: string | null;
  occurred_at: string;
}>;

/** Radene som skal lagres. Tom liste for hendelser som ikke gjelder feil. */
export function bounceRows(eventId: string, body: string): BounceRow[] {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return [];
  }
  const parsed = Payload.safeParse(json);
  if (!parsed.success) return [];
  const { created_at, data, type } = parsed.data;
  const occurredAt = new Date(created_at);
  if (Number.isNaN(occurredAt.getTime())) return [];
  return [data.to].flat().map((address, index) => ({
    provider_event_id: `${eventId}:${index}`,
    // «Kari Nordmann <kari@example.no>» eller bare adressen.
    normalized_email: (/<([^>]+)>/.exec(address)?.[1] ?? address)
      .trim()
      .toLowerCase(),
    reason: data.bounce?.type ?? type,
    occurred_at: occurredAt.toISOString(),
  }));
}
