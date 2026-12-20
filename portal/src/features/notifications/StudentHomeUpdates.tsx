import Link from "next/link";

import { Status } from "@/components/ui/Status";
import type { Pace } from "@/features/courses/pace";
import { describePace } from "@/features/pace/describe-pace";

import type { StudentNotificationList } from "./student-notifications";

import styles from "./StudentHomeUpdates.module.css";

const EVENT_FORMAT = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});

/**
 * STU-05 + STU-06: studentens varselliste og status mot anbefalt plan.
 *
 * Ligger som egen flate over læringsoversikten slik at det som har skjedd
 * siden sist leses før selve løpet. Ingen tekst her lover e-post: SMTP er
 * ikke i drift, og portalen er den eneste kanalen vi faktisk leverer i.
 */
export function StudentHomeUpdates({
  notifications,
  pace,
}: Readonly<{
  notifications: StudentNotificationList;
  pace: Pace | null;
}>) {
  const items = notifications.items;
  const hiddenCount = notifications.totalInWindow - items.length;
  if (!pace && items.length === 0) return null;
  const plan = pace ? describePace(pace) : null;

  return (
    <aside aria-labelledby="home-updates-title" className={styles.panel}>
      <div className={styles.card}>
        <div className={styles.head}>
          <p className={styles.eyebrow}>Siste 30 dager</p>
          <h2 id="home-updates-title">Varsler</h2>
        </div>

        {plan ? (
          <div className={styles.plan}>
            <Status tone={plan.tone}>{plan.label}</Status>
            <p>
              <strong>Status mot anbefalt plan.</strong> {plan.advice}
            </p>
          </div>
        ) : null}

        {items.length === 0 ? (
          <p className={styles.empty}>
            Ingenting er registrert de siste 30 dagene. Vurderinger, frister og
            meldinger dukker opp her.
          </p>
        ) : (
          // role="list" fordi WebKit fjerner listesemantikken når list-style
          // er none — uten den hører VoiceOver tre løse lenker og får aldri
          // vite hvor mange varsler som finnes.
          <ul className={styles.list} role="list">
            {items.map((notification) => (
              <li key={notification.id}>
                <Link className="nivaa-row-button" href={notification.href}>
                  <span className={styles.itemCopy}>
                    <span className={styles.itemLabel}>
                      {notification.label}
                    </span>
                    <strong>{notification.title}</strong>
                    <time dateTime={notification.at}>
                      {EVENT_FORMAT.format(new Date(notification.at))}
                    </time>
                  </span>
                  <Status tone={notification.tone}>
                    {notification.detail}
                  </Status>
                  <span aria-hidden="true" className={styles.arrow}>
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {hiddenCount > 0 ? (
          <p className={styles.empty}>
            {`${hiddenCount} eldre hendelse${hiddenCount === 1 ? "" : "r"} fra de siste 30 dagene vises ikke her.`}
          </p>
        ) : null}
      </div>
    </aside>
  );
}
