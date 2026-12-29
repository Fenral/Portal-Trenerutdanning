/** Svaret etter at administrator har vurdert eller registrert noe. */
export const EXAM_NOTICES: Readonly<
  Record<string, { text: string; error: boolean }>
> = {
  passed: { text: "Registrert som bestått.", error: false },
  failed: { text: "Registrert som ikke bestått.", error: false },
  comment: {
    text: "Skriv en begrunnelse når eksamenen ikke er bestått.",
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
  fravaer: { text: "Lagret. Forsøket teller ikke.", error: false },
  ekstra: { text: "Et ekstra forsøk er åpnet.", error: false },
  "forsok-dato": { text: "Velg en dato fram i tid.", error: true },
  "forsok-feil": {
    text: "Forsøket ble ikke endret. Last siden på nytt og prøv igjen.",
    error: true,
  },
  "ko-tom": { text: "Lagret. Alt er vurdert.", error: false },
  error: { text: "Resultatet ble ikke lagret. Prøv igjen.", error: true },
};
