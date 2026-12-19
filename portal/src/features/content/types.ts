export const CONTENT_KINDS = [
  "lesson",
  "quiz",
  "assignment",
  "practice_requirement",
  "attendance_requirement",
  "knowledge_test",
] as const;

export const REVISION_STATUSES = ["draft", "published", "superseded"] as const;

export const RESOURCE_AUDIENCES = ["teachers", "course_members"] as const;

export type ContentKind = (typeof CONTENT_KINDS)[number];

/** Visningsnavn for innholdstypen. Den interne verdien vises aldri. */
export const CONTENT_KIND_LABEL: Readonly<Record<ContentKind, string>> = {
  lesson: "Pensummodul",
  quiz: "Kontrollspørsmål",
  assignment: "Innlevering",
  practice_requirement: "Praksiskrav",
  attendance_requirement: "Oppmøtekrav",
  knowledge_test: "Kunnskapsprøve",
};
export type RevisionStatus = (typeof REVISION_STATUSES)[number];
export type ResourceAudience = (typeof RESOURCE_AUDIENCES)[number];
