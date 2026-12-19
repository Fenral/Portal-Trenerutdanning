import { createNotificationTransportFromEnvironment } from "@/features/notifications/smtp-transport";
import { BRAND_NAME } from "@/lib/brand";
import { getApplicationUrl } from "@/lib/supabase/environment";

import type { IssuedCredential } from "./admin-accounts";
import { LOGIN_LINK_PATH } from "./login-link";

/**
 * E-post er på når en avsender er satt opp (SMTP_HOST, SMTP_PORT og
 * SMTP_FROM). Uten dette sendes ingenting, og administratoren deler ut
 * lenkene selv fra lista på skjermen.
 */
export function isLoginMailConfigured(
  environment: NodeJS.ProcessEnv = process.env,
): boolean {
  return Boolean(
    environment.SMTP_HOST && environment.SMTP_PORT && environment.SMTP_FROM,
  );
}

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "long",
  timeZone: "Europe/Oslo",
});

export function loginMailText(
  credential: IssuedCredential,
  applicationUrl: string,
): string {
  const base = applicationUrl.replace(/\/+$/, "");
  return [
    `Hei ${credential.displayName},`,
    "",
    `du har fått tilgang til ${BRAND_NAME}, portalen for trenerutdanningen i Norges Golfforbund.`,
    "Åpne lenken under og lag ditt eget passord:",
    `${base}${LOGIN_LINK_PATH}?kode=${credential.loginToken}`,
    "",
    `Brukernavnet ditt er ${credential.email}.`,
    `Lenken virker én gang, fram til ${dateFormatter.format(new Date(credential.expiresAt))}.`,
    `Senere logger du inn på ${base}/logg-inn.`,
    "",
    "Har du ikke bedt om dette, kan du se bort fra e-posten.",
    "",
    "Vennlig hilsen",
    "Norges Golfforbund",
  ].join("\n");
}

/**
 * Sender lenkene på e-post når e-post er satt opp. Feiler én utsending,
 * markeres bare den som ikke sendt: lenka er fortsatt gyldig og vises på
 * skjermen, så administratoren kan dele den ut selv.
 */
export async function deliverLoginLinks(
  credentials: readonly IssuedCredential[],
): Promise<IssuedCredential[]> {
  if (!isLoginMailConfigured() || credentials.length === 0) {
    return credentials.map((credential) => ({ ...credential, emailed: false }));
  }

  const transport = createNotificationTransportFromEnvironment();
  const applicationUrl = getApplicationUrl();
  const delivered: IssuedCredential[] = [];

  for (const credential of credentials) {
    let emailed = false;
    try {
      await transport.sendEmail({
        to: credential.email,
        subject: `Tilgang til ${BRAND_NAME}`,
        text: loginMailText(credential, applicationUrl),
        correlationId: credential.profileId,
      });
      emailed = true;
    } catch {
      emailed = false;
    }
    delivered.push({ ...credential, emailed });
  }

  return delivered;
}

export function deliverySummary(
  credentials: readonly IssuedCredential[],
): string {
  if (credentials.length === 0 || !isLoginMailConfigured()) return "";
  const sent = credentials.filter((credential) => credential.emailed).length;
  if (sent === credentials.length) {
    return sent === 1
      ? " Lenken er sendt på e-post."
      : ` Lenkene er sendt på e-post til alle ${sent}.`;
  }
  return ` ${sent} av ${credentials.length} e-poster ble sendt. De andre må få lenken sin fra lista under.`;
}
