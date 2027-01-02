import { CATCH_UP_NOTICES } from "./catch-up-notices";

/** Svarene etter en handling på samlingssiden, for kurslærer og administrator. */
export const SESSION_NOTICES: Readonly<
  Record<string, { text: string; error?: boolean }>
> = {
  ...CATCH_UP_NOTICES,
  "note-saved": { text: "Teksten er lagret." },
  "note-error": { text: "Teksten kunne ikke lagres.", error: true },
  "program-saved": { text: "Programmet er lagret." },
  "program-deleted": { text: "Programpunktet er slettet." },
  "program-invalid": {
    text: "Sjekk programpunktet: dag, klokkeslett (til etter fra), tittel og at lenken er en https-adresse.",
    error: true,
  },
  "program-error": {
    text: "Programmet kunne ikke lagres.",
    error: true,
  },
  "lecturer-saved": { text: "Underviseren er lagret." },
  "lecturer-deleted": { text: "Underviseren er slettet." },
  "lecturer-invalid": {
    text: "Underviseren ble ikke lagret. Sjekk navn, mobil og e-post.",
    error: true,
  },
  "lecturer-error": { text: "Underviseren kunne ikke lagres.", error: true },
  "presentation-saved": { text: "Presentasjonen er lagret." },
  "presentation-invalid": {
    text: "Lenken må være en hel https-adresse.",
    error: true,
  },
  "presentation-error": {
    text: "Presentasjonen kunne ikke lagres.",
    error: true,
  },
  "attendance-saved": { text: "Oppmøtet er lagret." },
  "attendance-partial": {
    text: "Noe av oppmøtet ble ikke lagret. Kontroller radene og lagre på nytt.",
    error: true,
  },
  "attendance-error": {
    text: "Oppmøtet kunne ikke lagres. Kontroller fraværstimene.",
    error: true,
  },
  "invalid-attendance": {
    text: "Oppmøtet kunne ikke lagres. Kontroller fraværstimene.",
    error: true,
  },
};
