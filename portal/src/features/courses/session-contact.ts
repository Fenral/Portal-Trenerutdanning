/** Kontakten fra et innebygd oppslag, som kan komme som rad eller liste. */
export function sessionContactOf(embedded: unknown): string | null {
  const row = (Array.isArray(embedded) ? embedded[0] : embedded) as
    { contact: string } | null | undefined;
  return row?.contact ?? null;
}
