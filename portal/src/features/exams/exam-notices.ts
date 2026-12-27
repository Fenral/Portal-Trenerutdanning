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
  deadline: { text: "Ny frist er lagret.", error: false },
  "deadline-invalid": {
    text: "Velg en dato fram i tid, og skriv en kort begrunnelse.",
    error: true,
  },
  "deadline-error": {
    text: "Fristen ble ikke lagret. Last siden på nytt og prøv igjen.",
    error: true,
  },
  error: { text: "Resultatet ble ikke lagret. Prøv igjen.", error: true },
};
