import styles from "@/app/student/studieplan/page.module.css";
import { ChevronIcon } from "@/features/learning/icons";

import type { StudyPlan } from "./study-plans";

/**
 * Nivå, praksiskravet i ord, fakta og regler. Lukket som standard: siden
 * viser status, og forklaringen ligger ett klikk inn.
 */
export function AboutEducation({ plan }: Readonly<{ plan: StudyPlan }>) {
  return (
    <details className={`${styles.card} ${styles.about}`}>
      <summary className={styles.cardHead}>
        <h2>Om utdanningen</h2>
        <ChevronIcon className={styles.chevron} />
      </summary>
      <dl className={styles.facts}>
        <div>
          <dt>Nivå</dt>
          <dd>
            {plan.title} · {plan.nifLevel}
          </dd>
        </div>
        <div>
          <dt>Målgruppe</dt>
          <dd>{plan.targetGroup}</dd>
        </div>
        {plan.facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      <h3 className={styles.rulesTitle}>Krav for godkjenning</h3>
      <ul className={styles.rules}>
        {[
          plan.authorization.attendance,
          plan.authorization.pensum,
          plan.authorization.practice,
          plan.authorization.exams,
        ]
          .filter(Boolean)
          .map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
      </ul>
      <h3 className={styles.rulesTitle}>Praksis i klubb</h3>
      <ul className={styles.rules}>
        <li>{plan.practice.summary}</li>
        <li>
          Praksiskravet er minst {plan.practice.minimumHours} timer, og inntil
          20 % av dem kan være planlegging og evaluering.
        </li>
        <li>{plan.practice.supervisor}</li>
      </ul>
      <h3 className={styles.rulesTitle}>Regler</h3>
      <ul className={styles.rules}>
        {plan.rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </details>
  );
}
