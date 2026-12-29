import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  bounceRows,
  verifyWebhook,
} from "@/features/notifications/bounce-webhook";

const key = Buffer.from("hemmelig-nokkel").toString("base64");
const secret = `whsec_${key}`;
const now = new Date("2026-12-29T10:00:00Z");
const timestamp = String(now.getTime() / 1000);
const body = JSON.stringify({
  type: "email.bounced",
  created_at: "2026-12-29T09:59:00Z",
  data: { to: ["Kari <Kari@Example.no>"], bounce: { type: "Permanent" } },
});

function headers(overrides: Record<string, string> = {}): Headers {
  const signature = createHmac("sha256", Buffer.from(key, "base64"))
    .update(`msg_1.${timestamp}.${body}`)
    .digest("base64");
  return new Headers({
    "svix-id": "msg_1",
    "svix-timestamp": timestamp,
    "svix-signature": `v1,feil v1,${signature}`,
    ...overrides,
  });
}

describe("bounce-webhook", () => {
  it("godtar bare en ekte og fersk melding", () => {
    expect(verifyWebhook(body, headers(), secret, now)).toBe("msg_1");
    expect(verifyWebhook(`${body} `, headers(), secret, now)).toBeNull();
    expect(
      verifyWebhook(body, headers({ "svix-id": "msg_2" }), secret, now),
    ).toBeNull();
    expect(
      verifyWebhook(
        body,
        headers(),
        secret,
        new Date(now.getTime() + 6 * 60_000),
      ),
    ).toBeNull();
    expect(verifyWebhook(body, new Headers(), secret, now)).toBeNull();
  });

  it("lagrer adressen og årsaken, og hopper over andre hendelser", () => {
    expect(bounceRows("msg_1", body)).toEqual([
      {
        provider_event_id: "msg_1:0",
        normalized_email: "kari@example.no",
        reason: "Permanent",
        occurred_at: "2026-12-29T09:59:00.000Z",
      },
    ]);
    expect(
      bounceRows("msg_1", body.replace("email.bounced", "email.delivered")),
    ).toEqual([]);
    expect(bounceRows("msg_1", "ikke json")).toEqual([]);
  });
});
