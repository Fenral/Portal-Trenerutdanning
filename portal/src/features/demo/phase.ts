/**
 * Demoens tidspunkt i studiet: «før start» eller «midt i» (Sivert
 * 20.12.2026). Hvert tidspunkt er en egen demobruker med egne data; bryteren
 * bytter bruker via /test-login, og ruten husker valget i en informasjons-
 * cookie slik at menyen kan vise hvilket tidspunkt som er valgt.
 */
export type DemoPhase = "before" | "during";

export const DEMO_PHASE_COOKIE = "demo-fase";

export const DEMO_PHASES: ReadonlyArray<
  Readonly<{ id: DemoPhase; label: string }>
> = [
  { id: "before", label: "Før start" },
  { id: "during", label: "Midt i" },
];

/** Demobrukerne som viser et kull som ikke har startet. */
const BEFORE_START_ALIASES: ReadonlySet<string> = new Set([
  "student-for",
  "teacher-for",
]);

export function phaseForAlias(alias: string | null): DemoPhase {
  return alias && BEFORE_START_ALIASES.has(alias) ? "before" : "during";
}

export function parseDemoPhase(value: string | undefined): DemoPhase {
  return value === "before" ? "before" : "during";
}
