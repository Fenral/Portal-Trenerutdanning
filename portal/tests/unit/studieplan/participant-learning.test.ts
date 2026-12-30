import { describe, expect, it } from "vitest";

import {
  buildParticipantLearning,
  type ParticipantLearningInput,
} from "@/features/studieplan/participant-learning";

const input: ParticipantLearningInput = {
  modules: [
    {
      id: "m1",
      title: "Golfteknikk",
      activities: [
        {
          id: "l1",
          title: "Ballflukt",
          kind: "lesson",
          completed: true,
          required: true,
        },
        {
          id: "q1",
          title: "Spørsmål",
          kind: "quiz",
          completed: false,
          required: true,
        },
        {
          id: "l2",
          title: "Ekstra",
          kind: "lesson",
          completed: false,
          required: false,
        },
      ],
    },
    {
      id: "m2",
      title: "Praksis",
      activities: [
        {
          id: "p1",
          title: "Praksis i klubb",
          kind: "practice",
          completed: false,
          required: true,
        },
      ],
    },
  ],
  practicePlan: null,
  practiceLabel: "Hos kontaktperson",
  exams: [
    {
      activityId: "e1",
      title: "Årsplan del 1",
      label: "Ikke bestått",
      tone: "error",
      registerHere: false,
      passed: false,
      submissionId: "s1",
      comment: null,
      deadline: null,
      attempt: null,
      reopen: null,
    },
    {
      activityId: "dat",
      title: "DAT",
      label: "Bestått",
      tone: "success",
      registerHere: true,
      passed: true,
      submissionId: null,
      comment: null,
      deadline: null,
      attempt: null,
      reopen: null,
    },
  ],
  hasExams: true,
  attempts: [
    {
      enrollmentId: "en",
      activityId: "e1",
      kind: "assignment",
      attempt: 2,
      deadline: "2027-03-01T22:59:00Z",
      deadlines: ["2027-01-01T22:59:00Z", "2027-03-01T22:59:00Z"],
      pending: false,
      exhausted: false,
    },
  ],
  hrefs: {
    pensum: (id) => `/pensum/${id}`,
    practice: (id) => `/praksis/${id}`,
    exam: (id) => `/eksamen/${id ?? "liste"}`,
  },
};

describe("deltakerens læringsløp hos kurslæreren", () => {
  const [pensum, practice, exams] = buildParticipantLearning(input);

  it("teller pensum som deltakeren selv ser det", () => {
    expect(pensum).toMatchObject({ progress: "1 av 2", done: false });
    expect(pensum?.groups).toHaveLength(1);
    expect(pensum?.groups[0]?.items.map((item) => item.note)).toEqual([
      "Fullført",
      "Gjenstår",
      "Valgfri",
    ]);
  });

  it("viser resultat, ny frist og forsøk på eksamen", () => {
    expect(exams).toMatchObject({
      progress: "1 av 2",
      deadline: "Ny frist 1. mars 2027",
    });
    expect(exams?.groups[0]?.items[0]).toMatchObject({
      note: "Ikke bestått · Ny frist 1. mars 2027 · Forsøk 2 av 3",
      href: "/eksamen/s1",
    });
    expect(exams?.groups[0]?.items[1]).toMatchObject({
      note: "Bestått",
      done: true,
    });
  });

  it("sier hvor praksisrapporten ligger", () => {
    expect(practice?.groups[0]?.items.at(-1)).toMatchObject({
      title: "Praksisrapport",
      note: "Hos kontaktperson",
    });
  });

  it("har ikke eksamen på Trener 1", () => {
    expect(
      buildParticipantLearning({ ...input, exams: [], hasExams: false }).map(
        (section) => section.id,
      ),
    ).toEqual(["pensum", "practice"]);
  });
});
