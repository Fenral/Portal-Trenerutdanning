import {
  MAX_PLANNING_MINUTES,
  REQUIRED_PRACTICE_MINUTES,
} from "@/features/practice/totals";

export const REPORT_TYPES = [
  "course_progress",
  "practice",
  "attendance",
  "assessments",
  "deadlines",
  "completion",
  "t1_location_distribution",
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export type ReportDefinition = Readonly<{
  id:
    | ReportType
    | "t1_statistics"
    | "annual_summary"
    | "completion_matrix"
    | "participant_archive";
  label: string;
  description: string;
  formula: string;
  formulaVersion: string;
  excludeStatuses: readonly string[];
  sourceTables: readonly string[];
}>;

const FORMULA_VERSION = "2026.1";
const EXCLUDE_STATUSES = Object.freeze(["withdrawn"] as const);

function definition(
  input: Omit<ReportDefinition, "formulaVersion" | "excludeStatuses">,
): ReportDefinition {
  return Object.freeze({
    ...input,
    formulaVersion: FORMULA_VERSION,
    excludeStatuses: EXCLUDE_STATUSES,
    sourceTables: Object.freeze(input.sourceTables),
  });
}

/**
 * Én kilde til sannhet for rapportmetadata. UI, Excel og PDF importerer
 * disse definisjonene; formelteksten dupliseres aldri andre steder.
 */
export const reportDefinitions: Readonly<Record<ReportType, ReportDefinition>> =
  Object.freeze({
    course_progress: definition({
      id: "course_progress",
      label: "Kursstatus og progresjon",
      description: "Fremdrift per deltaker på kurset, med snitt for kurset.",
      formula:
        "Progresjon = fullførte obligatoriske progresjonspoeng delt på alle obligatoriske progresjonspoeng. Kullsnitt = gjennomsnitt av progresjon for deltakere som ikke har trukket seg.",
      sourceTables: [
        "enrollments",
        "profiles",
        "enrollment_progress",
        "attendance_records",
        "practice_submissions",
        "assignment_submissions",
      ],
    }),
    practice: definition({
      id: "practice",
      label: "Praksis",
      description: "Registrerte praksistimer og praksisstatus per deltaker.",
      formula: `Praksistimer = sum av registrerte minutter delt på 60, fordelt på planlegging og gjennomføring. Krav: ${REQUIRED_PRACTICE_MINUTES / 60} timer totalt og maks ${MAX_PLANNING_MINUTES / 60} timer planlegging.`,
      sourceTables: [
        "enrollments",
        "profiles",
        "practice_entries",
        "practice_submissions",
      ],
    }),
    attendance: definition({
      id: "attendance",
      label: "Oppmøte",
      description: "Oppmøtetimer og oppmøteprosent per deltaker.",
      formula:
        "Oppmøteprosent = registrerte oppmøtte minutter delt på planlagte minutter. Krav: minst 80 prosent.",
      sourceTables: ["enrollments", "profiles", "attendance_records"],
    }),
    assessments: definition({
      id: "assessments",
      label: "Vurderinger",
      description: "Innleveringsstatus per deltaker og arbeidskrav.",
      formula:
        "Én rad per innlevering med gjeldende status og versjonsnummer for arbeidskravet.",
      sourceTables: [
        "enrollments",
        "profiles",
        "activities",
        "assignment_submissions",
      ],
    }),
    deadlines: definition({
      id: "deadlines",
      label: "Frister",
      description:
        "Innleveringsfrister med antall innlevert og antall som mangler.",
      formula:
        "Mangler = aktive deltakere uten innsendt versjon av arbeidskravet ved genereringstidspunktet.",
      sourceTables: [
        "activities",
        "assignment_definitions",
        "assignment_submissions",
        "enrollments",
      ],
    }),
    completion: definition({
      id: "completion",
      label: "Fullføring",
      description: "Fullføringsstatus per deltaker med manglende krav.",
      formula:
        "Fullført = progresjon 100 prosent, oppmøte minst 80 prosent og godkjent praksis.",
      sourceTables: [
        "enrollments",
        "profiles",
        "enrollment_progress",
        "attendance_records",
        "practice_submissions",
      ],
    }),
    t1_location_distribution: definition({
      id: "t1_location_distribution",
      label: "Trener 1 per kurssted",
      description: "Antall aktive deltakere per Trener 1-kurssted.",
      formula:
        "Antall deltakere = påmeldinger på kursstedet som ikke har status trukket.",
      sourceTables: ["course_runs", "course_templates", "enrollments"],
    }),
  });

/**
 * Statistikk på tvers av kursene på ett nivå: alle kursene i et år, eller de
 * kursene administrator velger. Ikke en kursrapport, og derfor ikke i
 * REPORT_TYPES. Navnet følger nivået, så eksporten heter det den inneholder.
 */
export function statisticsDefinition(
  level: "T1" | "T2" | "T3",
): ReportDefinition {
  const name = `Trener ${level.slice(1)}`;
  return definition({
    id: "t1_statistics",
    label: `Statistikk ${name}`,
    description: `Nøkkeltall per ${name}-kurs og samlet for de valgte kursene.`,
    formula:
      "Påmeldte = påmeldinger som ikke er trukket. Fullført, oppmøtekrav og praksis telles med samme regler som fullføringsrapporten. Snitt progresjon og snitt oppmøte = gjennomsnitt over alle påmeldte i utvalget, ikke snitt av kurssnittene.",
    sourceTables: [
      "course_runs",
      "enrollments",
      "enrollment_progress",
      "attendance_records",
      "activity_completions",
    ],
  });
}

export const trainerOneStatisticsDefinition: ReportDefinition =
  statisticsDefinition("T1");

/** Første ark i årsrapporten: ett nivå per rad og en totalrad. */
export const annualSummaryDefinition: ReportDefinition = definition({
  id: "annual_summary",
  label: "Årsrapport",
  description: "Nøkkeltall per nivå for kursene som startet i året.",
  formula:
    "Påmeldte = påmeldinger som ikke er trukket. Fullført = alle krav på kurset er oppfylt. Fullført (%) = fullført delt på påmeldte. Snitt oppmøte = gjennomsnitt over alle påmeldte på nivået.",
  sourceTables: [
    "course_runs",
    "enrollments",
    "enrollment_progress",
    "attendance_records",
    "activity_completions",
  ],
});

/** Hva hver deltaker har fullført og mangler, på tvers av kurs. */
export const completionMatrixDefinition: ReportDefinition = definition({
  id: "completion_matrix",
  label: "Fullført og mangler",
  description: "Én rad per deltaker og én kolonne per krav.",
  formula:
    "Et pensumtema er fullført når alle obligatoriske deler i temaet er fullført. Oppmøte, praksis og eksamen følger samme regler som diplomet. Trukne deltakere er ikke med.",
  sourceTables: [
    "enrollments",
    "profiles",
    "activities",
    "activity_completions",
    "attendance_records",
  ],
});

export function isReportType(value: string): value is ReportType {
  return (REPORT_TYPES as readonly string[]).includes(value);
}

/** Arkivet: alle påmeldinger på alle kurs og år, med kontaktinfo. */
export const participantArchiveDefinition: ReportDefinition = definition({
  id: "participant_archive",
  label: "Deltakerarkiv",
  description: "Hvem som har fullført hva, også tidligere år.",
  formula:
    "Fullført betyr at deltakeren har diplom, eller at alle krav på kurset er oppfylt. Fullført dato er datoen på diplomet.",
  sourceTables: ["enrollments", "profiles", "course_runs", "certificates"],
});
