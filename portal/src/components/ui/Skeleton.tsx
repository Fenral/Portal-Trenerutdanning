import styles from "./Skeleton.module.css";

function Block({ height, width }: Readonly<{ height: string; width: string }>) {
  return <span className={styles.block} style={{ height, width }} />;
}

/**
 * Skjelett for en sidelasting. Skjermlesere får én kort beskjed via
 * role="status" i stedet for å lese opp de tomme blokkene.
 */
export function PageSkeleton({
  label,
  rows = 4,
}: Readonly<{ label: string; rows?: number }>) {
  return (
    <div aria-busy="true" className={styles.page} role="status">
      <span className="nivaa-sr-only">{label}</span>
      <Block height="0.75rem" width="9rem" />
      <Block height="2.25rem" width="min(22rem, 70%)" />
      <div className={styles.card} aria-hidden="true">
        <Block height="1rem" width="12rem" />
        <Block height="0.875rem" width="min(30rem, 90%)" />
        <Block height="3rem" width="11rem" />
      </div>
      <div className={styles.rows} aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <div className={styles.card} key={index}>
            <Block height="1rem" width="min(18rem, 60%)" />
            <Block height="0.875rem" width="min(24rem, 80%)" />
          </div>
        ))}
      </div>
    </div>
  );
}
