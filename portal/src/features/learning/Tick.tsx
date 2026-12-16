import { CheckIcon } from "./icons";
import styles from "./Tick.module.css";

/**
 * Haken: fullført eller ikke, ingenting imellom. Den visuelle sirkelen er
 * dekor; tilstanden leses opp som tekst.
 */
export function Tick({
  done,
  label,
}: Readonly<{ done: boolean; label?: string }>) {
  return (
    <span className={styles.tick} data-done={done ? "true" : "false"}>
      {done ? <CheckIcon className={styles.icon} /> : null}
      <span className="nivaa-sr-only">
        {label ?? (done ? "Fullført" : "Ikke fullført")}
      </span>
    </span>
  );
}
