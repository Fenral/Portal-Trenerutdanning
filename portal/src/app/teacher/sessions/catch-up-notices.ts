export const CATCH_UP_NOTICES: Readonly<
  Record<string, { text: string; error?: boolean }>
> = {
  "catch-up-saved": { text: "✓ Deltakeren er ført på samlingen." },
  "catch-up-removed": { text: "✓ Føringen er fjernet." },
  "catch-up-error": {
    text: "✕ Deltakeren kunne ikke føres. Samlingen kan være ført fra før.",
    error: true,
  },
  "catch-up-remove-error": {
    text: "✕ Føringen kunne ikke fjernes. Er kurset fullført, må utdanningsansvarlig rette det.",
    error: true,
  },
};
