import { describe, expect, it } from "vitest";

import { LOGIN_LINK_DAYS } from "@/features/access/accounts/admin-accounts";
import { HELP_CONTENT } from "@/features/guide/help";
import { HELP_PATH, type GuideRole } from "@/features/guide/steps";

const roles: readonly GuideRole[] = ["student", "teacher", "admin"];

function allText(role: GuideRole): string {
  return HELP_CONTENT[role].sections
    .flatMap((section) => [
      section.title,
      ...section.entries.map((entry) => `${entry.term ?? ""} ${entry.text}`),
    ])
    .join("\n");
}

describe("hjelpesidene", () => {
  it.each(roles)("%s har unike ankere og innhold i hver seksjon", (role) => {
    const sections = HELP_CONTENT[role].sections;
    const ids = sections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const section of sections) {
      expect(section.id).toMatch(/^[a-z0-9-]+$/);
      expect(section.entries.length).toBeGreaterThan(0);
    }
  });

  it("forklarer deltakerens nøkkelbegreper", () => {
    const text = allText("student");
    for (const term of [
      "Studieplan",
      "Studieløpet",
      "Pensum",
      "Velg minst 2 av 5",
      "20 %",
      "Send til godkjenning",
      "Send hele praksisen",
      "ny frist",
      "80 %",
      "automatisk",
      "Diplom",
      "Tavle",
      "Meldinger",
    ]) {
      expect(text).toContain(term);
    }
  });

  it("forklarer kurslærerens arbeid", () => {
    const text = allText("teacher");
    for (const term of [
      "Krever din handling",
      "Oppmøte",
      "Be om utbedring",
      "ny frist",
      "praksisrapport",
    ]) {
      expect(text).toContain(term);
    }
  });

  it("bruker samme lenkelevetid som brukeradministrasjonen", () => {
    expect(allText("admin")).toContain(`${LOGIN_LINK_DAYS} dager`);
  });

  it("har én hjelpeside per rolle", () => {
    expect(HELP_PATH).toEqual({
      student: "/student/hjelp",
      teacher: "/teacher/hjelp",
      admin: "/admin/hjelp",
    });
  });
});
