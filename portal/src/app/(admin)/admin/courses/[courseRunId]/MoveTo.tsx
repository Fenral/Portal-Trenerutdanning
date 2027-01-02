import type { MoveTarget } from "@/features/courses/move-targets";

import { moveEnrollmentAction } from "./actions";
import styles from "./MoveTo.module.css";

/**
 * «Flytt til»: ett trykk på kurset flytter deltakeren. Virker likt på mobil og
 * PC. En feil angres ved å flytte tilbake, så det spørres ikke én gang til.
 */
export function MoveTo({
  courseRunId,
  enrollmentId,
  from = "end",
  name,
  targets,
}: Readonly<{
  courseRunId: string;
  enrollmentId: string;
  /** Siden lista åpner seg fra. */
  from?: "start" | "end";
  name: string;
  targets: readonly MoveTarget[];
}>) {
  if (targets.length === 0) return null;
  const open = targets.filter((target) => !target.ended);
  const ended = targets.filter((target) => target.ended);
  return (
    <details className={styles.move} data-from={from}>
      <summary
        className="ds-button"
        data-color="neutral"
        data-density={from === "start" ? undefined : "compact"}
        data-variant="secondary"
      >
        Flytt til<span className="nivaa-sr-only"> et annet kurs: {name}</span>
      </summary>
      <form action={moveEnrollmentAction}>
        <input name="courseRunId" type="hidden" value={courseRunId} />
        <input name="enrollmentId" type="hidden" value={enrollmentId} />
        <TargetList name={name} targets={open} />
        {ended.length > 0 ? (
          <details open={open.length === 0 || undefined}>
            <summary>Avsluttede kurs</summary>
            <TargetList name={name} targets={ended} />
          </details>
        ) : null}
      </form>
    </details>
  );
}

function TargetList({
  name,
  targets,
}: Readonly<{ name: string; targets: readonly MoveTarget[] }>) {
  return (
    <ul>
      {targets.map((target) => (
        <li key={target.id}>
          <button name="targetCourseRunId" type="submit" value={target.id}>
            <span className="nivaa-sr-only">Flytt {name} til </span>
            {target.label}
          </button>
        </li>
      ))}
    </ul>
  );
}
