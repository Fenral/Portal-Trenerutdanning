import { describe, expect, it } from "vitest";

import { ConsoleNotificationTransport } from "@/features/notifications/console-transport";
import { createNotificationTransportFromEnvironment } from "@/features/notifications/smtp-transport";

describe("createNotificationTransportFromEnvironment", () => {
  it("kaster i ekte produksjon uten SMTP-konfig", () => {
    expect(() =>
      createNotificationTransportFromEnvironment({
        NODE_ENV: "production",
      } as NodeJS.ProcessEnv),
    ).toThrow(/SMTP configuration/);
  });

  it("bruker konsoll-transport i demo-produksjon uten SMTP-konfig", () => {
    const transport = createNotificationTransportFromEnvironment({
      NODE_ENV: "production",
      DEMO_MODE: "true",
    } as NodeJS.ProcessEnv);
    expect(transport).toBeInstanceOf(ConsoleNotificationTransport);
  });

  it("foretrekker SMTP når konfig finnes, også i demo", () => {
    const transport = createNotificationTransportFromEnvironment({
      NODE_ENV: "production",
      DEMO_MODE: "true",
      SMTP_HOST: "smtp.example.org",
      SMTP_PORT: "587",
      SMTP_FROM: "portal@example.org",
    } as NodeJS.ProcessEnv);
    expect(transport).not.toBeInstanceOf(ConsoleNotificationTransport);
  });
});
