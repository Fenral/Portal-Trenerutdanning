/**
 * «1 ulest melding», ikke «1 uleste meldinger» (INN-09).
 *
 * Norsk bøyes i entall ved nøyaktig én. Et grensesnitt som skriver «1
 * samlinger» ser ut som en maskin har fylt inn et tall i en mal — og det er
 * akkurat det som har skjedd.
 */
export function countLabel(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
