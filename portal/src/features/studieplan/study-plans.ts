/**
 * Studieplanene for Trener 1, 2 og 3 slik NGF har skrevet dem (utkast for
 * 2027, lastet opp av Sivert 18.12.2026). Teksten her er det deltakeren ser
 * på Studieplan-siden: omfang, organisering og hva som skal til for å bli
 * godkjent. Hva som faktisk er gjort, kommer fra læringsløpet, praksisen og
 * oppmøtet i databasen.
 *
 * Arbeidskravene i praksis ligger i databasen (practice_requirements) og
 * vises derfra, slik at kurslærerens godkjenning og deltakerens valg følger
 * med. Her står bare tallene og reglene rundt dem.
 */

export type StudyPlanLevel = 1 | 2 | 3;

export type StudyPlanFact = Readonly<{ label: string; value: string }>;

export type StudyPlanExam = Readonly<{
  title: string;
  description: string;
  /**
   * Gjennomføres på samling og registreres av kurslæreren; deltakeren
   * leverer ingenting (Sivert 18.12.2026: gjelder DAT).
   */
  registeredByTeacher?: boolean;
}>;

export type StudyPlan = Readonly<{
  level: StudyPlanLevel;
  title: string;
  /** Nivået i NIFs trenerløype, f.eks. «Innlæring og deltakelse». */
  nifLevel: string;
  targetGroup: string;
  facts: readonly StudyPlanFact[];
  practice: Readonly<{
    totalHours: number;
    minimumHours: number;
    mandatoryCount: number;
    electivesRequired: number;
    electivesAvailable: number;
    summary: string;
    supervisor: string;
  }>;
  /** Tom for Trener 1, som ikke har eksamen. */
  exams: readonly StudyPlanExam[];
  /** Kravene til autorisasjon, med studieplanens egne ord. */
  authorization: Readonly<{
    attendance: string;
    pensum: string;
    practice: string;
    exams: string | null;
  }>;
  rules: readonly string[];
}>;

const PRACTICE_DEADLINE_RULE =
  "Praksis må være lastet opp og godkjent innen 1. november. Ellers er neste mulighet til godkjenning 1. februar året etter.";

export const STUDY_PLANS: Readonly<Record<StudyPlanLevel, StudyPlan>> = {
  1: {
    level: 1,
    title: "Trener 1 Golf",
    nifLevel: "Innlæring og deltakelse",
    targetGroup: "Barn og nybegynnere",
    facts: [
      { label: "Omfang", value: "45 t undervisning og 45 t praksis" },
      { label: "Varighet", value: "Ca. 6–7 måneder, april–oktober" },
      {
        label: "Samlinger",
        value:
          "Samling 1 på våren (18 t) og samling 2 på høsten (12 t), pluss 15 t digitalt pensum",
      },
      { label: "Praksis", value: "I egen klubb mellom samlingene" },
    ],
    practice: {
      totalHours: 45,
      minimumHours: 25,
      mandatoryCount: 2,
      electivesRequired: 2,
      electivesAvailable: 5,
      summary:
        "Av 45 praksistimer er 25 timer styrt gjennom arbeidskrav, og 20 timer er fri praksis som logges.",
      supervisor:
        "Klubben oppgir en veileder eller kontaktperson ved påmelding. Veilederen bekrefter praksisloggen og vurderer den observerte økten.",
    },
    exams: [],
    authorization: {
      attendance: "Minst 80 % oppmøte på samlingene",
      pensum: "Lest alt pensum og bestått kontrollspørsmålene",
      practice:
        "45 timer praksis, med de obligatoriske og minst 2 valgfrie arbeidskrav godkjent",
      exams: null,
    },
    rules: [
      PRACTICE_DEADLINE_RULE,
      "Ikke godkjent arbeidskrav kan leveres på nytt én gang.",
    ],
  },
  2: {
    level: 2,
    title: "Trener 2 Golf",
    nifLevel: "Utvikling",
    targetGroup: "Juniorer og viderekomne",
    facts: [
      { label: "Omfang", value: "75 t undervisning og 75 t praksis" },
      { label: "Varighet", value: "Ca. 9 måneder, mars–november" },
      {
        label: "Samlinger",
        value:
          "Tre samlinger: mars, juni og oktober/november, pluss digitalt pensum og tre webinarer",
      },
      {
        label: "Praksis",
        value:
          "Hele sesongen: plan før sesongstart, gjennomføring mellom samling 1 og 2, evaluering før samling 3",
      },
    ],
    practice: {
      totalHours: 75,
      minimumHours: 40,
      mandatoryCount: 3,
      electivesRequired: 2,
      electivesAvailable: 6,
      summary:
        "Av 75 praksistimer er 30 timer styrt gjennom arbeidskrav, og 45 timer er fri praksis som logges.",
      supervisor:
        "Klubben oppgir en veileder eller kontaktperson ved påmelding. Veilederen går gjennom sesongplanen, bekrefter praksisloggen og vurderer den observerte økten.",
    },
    exams: [
      {
        title: "D-plane og geometri",
        description:
          "Lag en video der du presenterer D-plane og svinggeometri.",
      },
      {
        title: "Periodeplan",
        description:
          "Lag sammen med utøveren minst to langsiktige mål over en periode på to måneder: ett for golfferdigheter og ett for livsferdigheter.",
      },
    ],
    authorization: {
      attendance: "Minst 80 % oppmøte på samlinger og webinarer",
      pensum: "Lest alt pensum og bestått kontrollspørsmålene",
      practice:
        "75 timer praksis, med de obligatoriske og minst 2 valgfrie arbeidskrav godkjent",
      exams: "D-plane og geometri og periodeplan bestått",
    },
    rules: [
      PRACTICE_DEADLINE_RULE,
      "Ikke godkjent mappe eller arbeidskrav kan leveres på nytt én gang innen fire uker.",
      "Eksamenene vurderes til godkjent eller ikke godkjent. Du har tre forsøk på hver. Stryker du tre ganger, må du søke deg inn og ta Trener 2 på nytt.",
    ],
  },
  3: {
    level: 3,
    title: "Trener 3 / PGA Coach",
    nifLevel: "Utvikling og prestasjon",
    targetGroup: "Golfspillere på alle nivåer, også prestasjonsspillere",
    facts: [
      { label: "Omfang", value: "90 t undervisning og 90 t praksis" },
      { label: "Varighet", value: "Ca. 18 måneder, to golfsesonger" },
      {
        label: "Samlinger",
        value:
          "Fem NGF-golfsamlinger og NIFs fellessamling, pluss tre webinarer",
      },
      { label: "Praksis", value: "I egen klubb over to sesonger" },
    ],
    practice: {
      totalHours: 90,
      minimumHours: 45,
      mandatoryCount: 4,
      electivesRequired: 3,
      electivesAvailable: 6,
      summary:
        "Av 90 praksistimer er 45 timer styrt gjennom arbeidskrav, og 45 timer er fri praksis som logges.",
      supervisor:
        "Klubben oppgir en veileder eller kontaktperson ved påmelding, helst en PGA-trener. Veilederen bekrefter praksisloggen og observerer to leksjoner.",
    },
    exams: [
      {
        title: "Demonstration Ability Test (DAT)",
        description:
          "Demonstrer ulike ballbaner og forklar D-plane, geometri og anatomi. Testen tar ca. 30 minutter og registreres av kurslæreren.",
        registeredByTeacher: true,
      },
      {
        title: "Årsplan del 1",
        description:
          "Lag en årsplan sammen med utøveren etter NGFs årsplanmal, basert på utøverens mål, forutsetninger og utviklingsbehov.",
      },
      {
        title: "Årsplan del 2",
        description:
          "Gjennomfør et strukturert evalueringsmøte med utøveren du har fulgt gjennom året, bygd på årsplanen.",
      },
    ],
    authorization: {
      attendance: "Minst 80 % oppmøte på samlinger og webinarer",
      pensum: "Lest alt pensum og bestått kontrollspørsmålene",
      practice:
        "90 timer praksis, med de obligatoriske og minst 3 valgfrie arbeidskrav godkjent",
      exams: "DAT, årsplan del 1 og årsplan del 2 bestått",
    },
    // Praksisfristen for Trener 3 er ikke avklart (Sivert 18.12.2026).
    rules: [
      "Ikke godkjent mappe eller arbeidskrav kan leveres på nytt én gang innen fire uker.",
      "Eksamenene vurderes til godkjent eller ikke godkjent. Du har tre forsøk på hver. Stryker du tre ganger, må du søke deg inn og ta Trener 3 / PGA Coach på nytt.",
      "Godkjent Trener 3 gir tittelen PGA Coach og kvalifiserer for medlemskap i PGA of Norway.",
    ],
  },
};

export function studyPlanFor(
  level: number | null | undefined,
): StudyPlan | null {
  if (level === 1 || level === 2 || level === 3) return STUDY_PLANS[level];
  return null;
}

/**
 * Eksamenene ligger som innleveringer i et eget tema i læringsløpet. Temaet
 * kjennes igjen på navnet, så den som bygger løpet bare kaller det «Eksamen».
 */
/** Eksamenen i studieplanen med samme navn som aktiviteten i læringsløpet. */
export function studyPlanExam(
  plan: StudyPlan | null,
  activityTitle: string,
): StudyPlanExam | null {
  const key = activityTitle.trim().toLowerCase();
  return (
    plan?.exams.find((exam) => exam.title.trim().toLowerCase() === key) ?? null
  );
}

export function isExamModuleTitle(title: string): boolean {
  return /^eksamen(er)?\b/i.test(title.trim());
}
