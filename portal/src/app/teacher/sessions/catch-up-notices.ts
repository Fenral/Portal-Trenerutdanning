export const CATCH_UP_NOTICES: Readonly<
  Record<string, { text: string; error?: boolean }>
> = {
  "catch-up-saved": {
    text: "✓ Deltakeren står nå i oppmøtelista på begge kursene.",
  },
  "catch-up-removed": { text: "✓ Avtalen er fjernet på begge kursene." },
  "catch-up-error": {
    text: "✕ Deltakeren kunne ikke legges til. Samlingen kan være ført eller avtalt fra før.",
    error: true,
  },
  "catch-up-remove-error": {
    text: "✕ Avtalen kunne ikke fjernes. Er kurset fullført, må utdanningsansvarlig rette det.",
    error: true,
  },
};
