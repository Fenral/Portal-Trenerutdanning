export type ProgressProps = Readonly<{
  value: number;
  label: string;
  /**
   * Tilgjengelig navn når den synlige etiketten ikke skiller denne linjen fra
   * naboene («1 av 1 gjennomført» fem ganger på rad). Uten den hører en
   * skjermleserbruker fem identiske indikatorer uten å vite hvilken modul de
   * gjelder.
   */
  ariaLabel?: string;
}>;

/**
 * Én klamring for alle fremdriftsindikatorer: NaN/uendelig blir 0, og verdien
 * holdes i 0–100 så aria-valuenow aldri overstiger aria-valuemax og fyllet
 * aldri renner over sporet.
 */
export function clampPercentage(value: number): number {
  const finiteValue = Number.isFinite(value) ? value : 0;
  return Math.min(100, Math.max(0, Math.round(finiteValue)));
}

export function Progress({ value, label, ariaLabel }: ProgressProps) {
  const safeValue = clampPercentage(value);

  return (
    <div className="nivaa-progress">
      <div className="nivaa-progress__label">
        <span>{label}</span>
        <strong>{safeValue} %</strong>
      </div>
      <div
        aria-label={ariaLabel ?? label}
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={safeValue}
        aria-valuetext={`${safeValue} prosent`}
        className="nivaa-progress__track"
        role="progressbar"
      >
        <span style={{ width: `${safeValue}%` }} />
      </div>
    </div>
  );
}
