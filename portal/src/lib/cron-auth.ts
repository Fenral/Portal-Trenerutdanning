import { createHash, timingSafeEqual } from "node:crypto";

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Vercel Cron sender `Authorization: Bearer <CRON_SECRET>`. Begge sider
 * hashes til lik lengde slik at timingSafeEqual kan brukes trygt.
 */
export function isAuthorizedCronRequest(
  authorizationHeader: string | null,
  secret: string,
): boolean {
  return timingSafeEqual(
    sha256(authorizationHeader ?? ""),
    sha256(`Bearer ${secret}`),
  );
}

/**
 * Felles inngang for cron-rutene: 503 uten hemmelighet (skal synes i
 * loggene), 401 ved feil nøkkel, ellers null.
 */
export function rejectCronRequest(
  request: Request,
  routeName: string,
): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error(
      `CRON_SECRET is not configured; the ${routeName} cron cannot run.`,
    );
    return new Response("CRON_SECRET is not configured", { status: 503 });
  }
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), secret)) {
    return new Response(null, { status: 401 });
  }
  return null;
}
