/** Svaret etter at kurslæreren har registrert et eksamensresultat. */
export const EXAM_NOTICES: Readonly<
  Record<string, { text: string; error: boolean }>
> = {
  passed: { text: "Registrert som godkjent.", error: false },
  failed: { text: "Registrert som ikke godkjent.", error: false },
  comment: {
    text: "Skriv en begrunnelse når eksamenen ikke er godkjent.",
    error: true,
  },
  error: { text: "Resultatet ble ikke lagret. Prøv igjen.", error: true },
};
