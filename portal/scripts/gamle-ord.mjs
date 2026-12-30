/**
 * Ord Sivert har tatt ut av portalen, og hva som skal stå i stedet.
 * Brukes av vakta i tests/unit/words/old-words.test.ts og av maal-regler.mjs.
 */
export const OLD_WORDS = [
  { source: "innlevering", use: "eksamen" },
  { source: "kurs ?leder", use: "kurslærer" },
  { source: "redaktør", use: "rollen er fjernet" },
  // «trenerveileder» er NGFs navn på heftet Impact, og «veileder på» er verbet.
  { source: "(?<!trener)veileder(?! på )", use: "mentor" },
  { source: "du er her", use: "i dag" },
];
