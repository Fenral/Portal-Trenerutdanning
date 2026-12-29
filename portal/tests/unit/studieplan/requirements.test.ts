import { describe, expect, it } from "vitest";

import type { MatrixRowTotal } from "@/features/attendance/matrix";
import { activityNote } from "@/features/learning/activity-links";
import type {
  StudentLearningActivity,
  StudentLearningPathView,
} from "@/features/learning/student-learning-data";
import { buildStudyPlanView } from "@/features/studieplan/requirements";
import {
  isExamModuleTitle,
  studyPlanExam,
  STUDY_PLANS,
} from "@/features/studieplan/study-plans";

function activity(
  overrides: Partial<StudentLearningActivity> &
    Pick<StudentLearningActivity, "id" | "title" | "activityType">,
): StudentLearningActivity {
  return {
    moduleId: "m1",
    moduleTitle: "Tema",
    description: null,
    completionMode: "submission_approved",
    contentItemId: null,
    contentRevisionId: null,
    externalUrl: null,
    learningObjectives: [],
    pensumActivityId: null,
    required: true,
    completed: false,
    access: { state: "open" },
    submissionState: null,
    sortOrder: 1,
    ...overrides,
  } as StudentLearningActivity;
}

const activities: StudentLearningActivity[] = [
  activity({
    id: "q1",
    title: "Kontrollspørsmål",
    activityType: "quiz",
    completed: true,
  }),
  activity({ id: "q2", title: "Kontrollspørsmål 2", activityType: "quiz" }),
  activity({
    id: "p1",
    title: "Praksis i klubb",
    activityType: "practice",
    practiceRequirements: [
      {
        id: "a",
        title: "Praksis",
        kind: "mandatory",
        done: false,
        note: "Påbegynt",
      },
      {
        id: "b",
        title: "Periodeplan",
        kind: "mandatory",
        done: true,
        note: null,
      },
      { id: "c", title: "Turnering", kind: "elective", done: true, note: null },
      {
        id: "total",
        title: "75 timer totalt",
        kind: "total",
        done: false,
        note: "46,5 t ført",
      },
    ],
  }),
  activity({
    id: "e1",
    title: "D-plane og geometri",
    activityType: "assignment",
    moduleId: "eks",
    moduleTitle: "Eksamen",
    completed: true,
    exam: { registeredByTeacher: false },
  }),
  activity({
    id: "e2",
    title: "Periodeplan",
    activityType: "assignment",
    moduleId: "eks",
    moduleTitle: "Eksamen",
    submissionState: "graded",
    exam: { registeredByTeacher: false },
  }),
];

const learningPath = {
  id: "lp",
  courseRunId: "run-2",
  courseTitle: "Trener 2 · 2026",
  startYear: 2026,
  level: 2,
  title: "Løp",
  enrollmentId: "en",
  percentage: 0,
  completedRequiredCount: 0,
  totalRequiredCount: 0,
  modules: [],
  activities,
  nextActivity: null,
} satisfies StudentLearningPathView;

const attendance: MatrixRowTotal = {
  recorded: true,
  complete: true,
  recordedCount: 3,
  sessionCount: 3,
  percentage: 92,
  meetsRequirement: true,
};

describe("studieplan: krav for godkjenning", () => {
  it("lager én linje per krav, med eksamen bare der studieplanen har det", () => {
    const view = buildStudyPlanView(learningPath, attendance);
    expect(view?.gates.map((gate) => gate.id)).toEqual([
      "attendance",
      "pensum",
      "practice",
      "exams",
    ]);
    const t1 = buildStudyPlanView({ ...learningPath, level: 1 }, attendance);
    expect(t1?.gates.map((gate) => gate.id)).not.toContain("exams");
  });

  it("teller pensum uten praksis og eksamen, og viser framdriften", () => {
    const view = buildStudyPlanView(learningPath, attendance);
    const byId = new Map(view?.gates.map((gate) => [gate.id, gate]));
    expect(byId.get("attendance")?.done).toBe(true);
    expect(byId.get("pensum")?.progress).toBe("50 % · 1 av 2");
    expect(byId.get("practice")?.progress).toBe("46,5 t av 75 t");
    expect(byId.get("exams")?.progress).toBe("1 av 2");
    expect(view?.doneCount).toBe(1);
  });

  it("fører innleveringer utenfor eksamenstemaet som eksamen, ikke pensum", () => {
    const view = buildStudyPlanView(
      {
        ...learningPath,
        activities: [
          ...activities,
          activity({ id: "i1", title: "Øktplan", activityType: "assignment" }),
        ],
      },
      attendance,
    );
    const byId = new Map(view?.gates.map((gate) => [gate.id, gate]));
    expect(byId.get("pensum")?.progress).toBe("50 % · 1 av 2");
    expect(byId.get("exams")?.progress).toBe("1 av 3");
    expect(byId.get("exams")?.href).toBe("/student/assignments?kurs=run-2");
    expect(view?.exams.map((exam) => exam.title)).toContain("Øktplan");
  });

  it("viser strøket eksamen uten å telle forsøk", () => {
    expect(activityNote(activities[4])).toBe("Ikke bestått");
    expect(activityNote(activities[3])).toBeNull();
  });

  it("viser oppmøtet mot kravet og fristen som gjelder nå", () => {
    const attempt = (activityId: string, number: number, deadline: string) =>
      ({
        enrollmentId: "en",
        activityId,
        kind: "assignment",
        attempt: number,
        deadline,
        deadlines: [deadline],
        pending: false,
        exhausted: false,
      }) as const;
    const view = buildStudyPlanView(learningPath, attendance, [
      attempt("p1", 1, "2027-02-01T22:59:00Z"),
      attempt("e1", 1, "2026-10-01T21:59:00Z"),
      attempt("e2", 2, "2027-03-01T22:59:00Z"),
    ]);
    const byId = new Map(view?.gates.map((gate) => [gate.id, gate]));
    expect(byId.get("attendance")?.progress).toBe("92 %, minst 80 %");
    expect(byId.get("practice")?.deadline).toBe("Frist 1. feb. 2027");
    // e1 er bestått, så fristen er den nye på e2.
    expect(byId.get("exams")?.deadline).toBe("Ny frist 1. mars 2027");
  });

  it("uten førte samlinger er oppmøtet ikke oppfylt", () => {
    const view = buildStudyPlanView(learningPath, null);
    expect(view?.gates[0]).toMatchObject({
      done: false,
      progress: "Krav minst 80 %",
    });
  });

  it("kjenner igjen eksamenstemaet og DAT", () => {
    expect(isExamModuleTitle("Eksamen")).toBe(true);
    expect(isExamModuleTitle("Eksamener")).toBe(true);
    expect(isExamModuleTitle("Arbeidskrav")).toBe(false);
    expect(
      studyPlanExam(STUDY_PLANS[3], "Demonstration Ability Test (DAT)")
        ?.registeredByTeacher,
    ).toBe(true);
    expect(studyPlanExam(STUDY_PLANS[3], "Årsplan del 1")?.title).toBe(
      "Årsplan del 1",
    );
    expect(studyPlanExam(STUDY_PLANS[3], "Årsplan del 2")?.title).toBe(
      "Årsplan del 2",
    );
  });
});
