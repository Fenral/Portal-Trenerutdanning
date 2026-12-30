/**
 * Ord Sivert har tatt ut av portalen, og hva som skal stå i stedet.
 * Brukes av vakta i tests/unit/words/old-words.test.ts og av maal-regler.mjs.
 */
export const OLD_WORDS = [
  { source: "innlevering", use: "eksamen" },
  { source: "kurs ?leder", use: "kurslærer" },
  { source: "redaktør", use: "rollen er fjernet" },
  // «trenerveileder» er NGFs navn på heftet Impact, og «veileder på» er verbet.
  { source: "(?<!trener)veileder(?! på )", use: "kontaktperson" },
  // Ikke navn i koden, som mentorName og mentor_signoff.
  {
    source: "(?<![\\w-])mentor(en|ens|er|ene|enes|s)?(?![\\w-])",
    use: "kontaktperson",
  },
  { source: "du er her", use: "i dag" },
];
