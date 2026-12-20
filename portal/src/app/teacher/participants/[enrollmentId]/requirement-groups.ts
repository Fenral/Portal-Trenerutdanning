import { isExamModuleTitle } from "@/features/studieplan/study-plans";

export type RequirementGroupKey = "oppstart" | "pensum" | "praksis" | "eksamen";

export type RequirementModule = Readonly<{
  id: string;
  title: string;
  completedCount: number;
  totalCount: number;
}>;

export type RequirementGroup<M extends RequirementModule> = Readonly<{
  key: RequirementGroupKey;
  title: string;
  modules: readonly M[];
  completedCount: number;
  totalCount: number;
}>;

/** Rekkefølgen deltakeren møter kravene i: oppstart først, eksamen sist. */
const GROUP_ORDER: readonly Readonly<{
  key: RequirementGroupKey;
  title: string;
}>[] = [
  { key: "oppstart", title: "Oppstart" },
  { key: "pensum", title: "Pensum" },
  { key: "praksis", title: "Praksis" },
  { key: "eksamen", title: "Eksamen" },
];

export function requirementGroupFor(title: string): RequirementGroupKey {
  const normalized = title.trim().toLowerCase();
  if (/^(kom i gang|oppstart)\b/.test(normalized)) return "oppstart";
  if (isExamModuleTitle(title) || /^innlevering/.test(normalized)) {
    return "eksamen";
  }
  if (/praksis/.test(normalized)) return "praksis";
  return "pensum";
}

/**
 * Deler modulene i læringsløpet inn i kravene fra studieplanen, i
 * kronologisk rekkefølge. Modulenes egen rekkefølge beholdes inne i hvert
 * krav, og tomme krav tas ikke med.
 */
export function groupModulesByRequirement<M extends RequirementModule>(
  modules: readonly M[],
): RequirementGroup<M>[] {
  return GROUP_ORDER.map(({ key, title }) => {
    const groupModules = modules.filter(
      (module) => requirementGroupFor(module.title) === key,
    );
    return {
      key,
      title,
      modules: groupModules,
      completedCount: groupModules.reduce(
        (sum, module) => sum + module.completedCount,
        0,
      ),
      totalCount: groupModules.reduce(
        (sum, module) => sum + module.totalCount,
        0,
      ),
    };
  }).filter((group) => group.modules.length > 0);
}
