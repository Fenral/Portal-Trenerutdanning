import { describe, expect, it, vi } from "vitest";

import { kravActivityFor } from "@/app/teacher/participants/participant-list";
import { pensumPercentage } from "@/features/attendance/participant-table-data";
import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";

vi.mock("@/app/teacher/eksamen/actions", () => ({
  recordExamResultAction: vi.fn(),
}));

function participant(
  enrollmentId: string,
  activities: readonly { id: string; completed: boolean }[],
): TeacherParticipantListItem {
  return {
    enrollmentId,
    courseRunId: "run-1",
    studentName: "Selma Dahl",
    clubName: "Klubb",
    courseTitle: "Trener 1",
    status: "active",
    progressPercentage: 50,
    attendancePercentage: 80,
    attendanceRawRatio: 0.8,
    attendanceRecordedSessionCount: 2,
    attendanceMet: false,
    modules: [
      {
        id: "mod-1",
        title: "Modul 1",
        sortOrder: 1,
        completedCount: 0,
        totalCount: activities.length,
        percentage: 0,
        activities: activities.map((activity, index) => ({
          id: activity.id,
          title: `Krav ${activity.id}`,
          completed: activity.completed,
          kind: "content",
          required: true,
          sortOrder: index,
        })),
      },
    ],
  };
}

describe("kravActivityFor (?krav=-filteret i deltakerlista)", () => {
  it("finner kravet med fullføringsstatus for deltakere som har det i løpet", () => {
    const withKrav = participant("enr-1", [
      { id: "act-1", completed: false },
      { id: "act-2", completed: true },
    ]);

    expect(kravActivityFor(withKrav, "act-2")).toMatchObject({
      id: "act-2",
      completed: true,
    });
    expect(kravActivityFor(withKrav, "act-1")).toMatchObject({
      completed: false,
    });
  });

  it("gir null for deltakere i andre kull, så lista kan filtreres på kravet", () => {
    const otherCohort = participant("enr-2", [
      { id: "annet-krav", completed: true },
    ]);

    expect(kravActivityFor(otherCohort, "act-2")).toBeNull();
  });
});

describe("pensumPercentage", () => {
  const person = participant("enr-1", [
    { id: "leksjon", completed: true },
    { id: "quiz", completed: false },
    { id: "praksis", completed: true },
  ]);

  it("teller bare pensum, ikke praksis og andre krav", () => {
    const types = new Map([
      ["leksjon", "lesson"],
      ["quiz", "quiz"],
      ["praksis", "practice"],
    ]);
    expect(pensumPercentage(person, types)).toBe(50);
  });

  it("gir null når kurset ikke har pensum", () => {
    expect(pensumPercentage(person, new Map())).toBeNull();
  });
});
