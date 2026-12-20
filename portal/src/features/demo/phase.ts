/**
 * Demoens tidspunkt i studiet: «før start» eller «midt i» (Sivert
 * 20.12.2026). Hvert tidspunkt er en egen demobruker med egne data; bryteren
 * bytter bruker via /test-login, og ruten husker valget i en informasjons-
 * cookie slik at menyen kan vise hvilket tidspunkt som er valgt.
 */
export type DemoPhase = "before" | "during" | "completed";

export const DEMO_PHASE_COOKIE = "demo-fase";

export const DEMO_PHASES: ReadonlyArray<
  Readonly<{ id: DemoPhase; label: string }>
> = [
  { id: "before", label: "Før start" },
  { id: "during", label: "Midt i" },
  { id: "completed", label: "Fullført" },
];

/** Demobrukerne som viser et kull som ikke har startet. */
const BEFORE_START_ALIASES: ReadonlySet<string> = new Set([
  "student-for",
  "teacher-for",
]);

/** Demobrukerne som viser et kull som er ferdig, med diplom. */
const COMPLETED_ALIASES: ReadonlySet<string> = new Set([
  "student-ferdig",
  "teacher-ferdig",
]);

/**
 * Satt av /test-login når man bytter til «Fullført»: feiringen på Hjem vises
 * da på nytt, så den kan vises fram i demoen mer enn én gang.
 */
export const DEMO_CELEBRATION_COOKIE = "demo-feiring";

export function phaseForAlias(alias: string | null): DemoPhase {
  if (alias && BEFORE_START_ALIASES.has(alias)) return "before";
  if (alias && COMPLETED_ALIASES.has(alias)) return "completed";
  return "during";
}

export function parseDemoPhase(value: string | undefined): DemoPhase {
  return value === "before" || value === "completed" ? value : "during";
}
