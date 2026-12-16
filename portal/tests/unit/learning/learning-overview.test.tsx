import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

// Vitest kjører uten `globals`, så testing-library rydder ikke selv mellom
// testene — uten dette hoper renderingene seg opp i samme document.
afterEach(cleanup);

import { LearningOverview } from "@/features/learning/LearningOverview";
import { ThemeView } from "@/features/learning/ThemeView";
import type { CourseScheduleView } from "@/features/learning/course-timeline-data";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";

/** a1 er levert og ligger hos læreren; a2 er det som faktisk gjenstår. */
function learningPath(
  overrides: Partial<StudentLearningPathView> = {},
): StudentLearningPathView {
  const activities = [
    {
      id: "a1",
      moduleId: "mod-1",
      moduleTitle: "Modul 1",
      title: "Refleksjonsnotat",
      description: null,
      activityType: "assignment",
      completionMode: "submission_approved",
      contentItemId: null,
      contentRevisionId: null,
      externalUrl: null,
      learningObjectives: [],
      pensumActivityId: null,
      required: true,
      completed: false,
      access: { state: "open", missing: [] },
      submissionState: "submitted",
      sortOrder: 1,
    },
    {
      id: "a2",
      moduleId: "mod-1",
      moduleTitle: "Modul 1",
      title: "Praksisrapport",
      description: null,
      activityType: "assignment",
      completionMode: "submission_approved",
      contentItemId: null,
      contentRevisionId: null,
      externalUrl: null,
      learningObjectives: [],
      pensumActivityId: null,
      required: true,
      completed: false,
      access: { state: "open", missing: [] },
      submissionState: null,
      sortOrder: 2,
    },
  ];

  return {
    id: "path-1",
    courseRunId: "run-1",
    courseTitle: "Trener 1",
    startYear: 2026,
    title: "Trener 1 – løpet",
    enrollmentId: "enr-1",
    percentage: 0,
    completedRequiredCount: 0,
    totalRequiredCount: 2,
    modules: [
      {
        id: "mod-1",
        title: "Modul 1",
        description: null,
        sortOrder: 1,
        completedCount: 0,
        totalCount: 2,
        activities,
      },
    ],
    activities,
    nextActivity: activities[1],
    ...overrides,
  } as unknown as StudentLearningPathView;
}

function schedule(dateLabel: string | null): CourseScheduleView {
  return {
    timeline: {
      events: dateLabel
        ? [
            {
              id: "deadline-a2",
              kind: "deadline",
              title: "Praksisrapport",
              dateLabel,
              href: "/student/assignments/a2",
              state: "upcoming",
            },
          ]
        : [],
      undated: [],
      nowIndex: 0,
      todayLabel: "3. september",
    },
    sessions: [],
  } as unknown as CourseScheduleView;
}

describe("LearningOverview – STU-01", () => {
  it("viser «Til vurdering» på aktiviteten studenten har levert", () => {
    const path = learningPath();
    render(<ThemeView learningPath={path} module={path.modules[0]} />);

    const list = screen.getByRole("list", { name: "Innhold i Modul 1" });
    expect(within(list).getByText("Til vurdering")).toBeTruthy();
  });

  it("viser temaene med lenke inn til hvert tema", () => {
    render(
      <LearningOverview
        learningPath={learningPath()}
        schedule={schedule(null)}
      />,
    );

    const link = within(
      screen.getByRole("region", { name: "Temaer" }),
    ).getByRole("link", { name: /Modul 1/ });
    expect(link.getAttribute("href")).toBe(
      "/student/courses/run-1/temaer/mod-1",
    );
    expect(within(link).getByText("Ikke fullført")).toBeTruthy();
  });

  it("lar aldri «Anbefalt neste steg» peke på det som ligger til vurdering", () => {
    render(
      <LearningOverview
        learningPath={learningPath()}
        schedule={schedule(null)}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Praksisrapport" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Refleksjonsnotat" }),
    ).toBeNull();
  });
});

describe("LearningOverview – STU-02", () => {
  it("viser gjeldende frist på neste-steg-kortet", () => {
    render(
      <LearningOverview
        learningPath={learningPath()}
        schedule={schedule("12. des.")}
      />,
    );

    expect(screen.getByText("Frist 12. des.")).toBeTruthy();
  });

  it("sier ikke «Frist» når aktiviteten ikke har noen", () => {
    render(
      <LearningOverview
        learningPath={learningPath()}
        schedule={schedule(null)}
      />,
    );

    expect(screen.queryByText(/^Frist /)).toBeNull();
  });
});

describe("LearningOverview – samlingsruta", () => {
  function routedPath(): StudentLearningPathView {
    const base = learningPath();
    return {
      ...base,
      modules: [{ ...base.modules[0], beforeSessionNumber: 1 }],
    };
  }

  function routedSchedule(): CourseScheduleView {
    return {
      ...schedule("12. des."),
      sessions: [
        {
          id: "s1",
          title: "Samling 1",
          dateLabel: "20. mars",
          scheduleLabel: "fre 20. mars · 13:00–18:00",
          locationText: "Elverum",
          isYouthDrive: false,
        },
      ],
    };
  }

  it("ordner temaene etter samlingen de skal være lest før", () => {
    render(
      <LearningOverview
        learningPath={routedPath()}
        schedule={routedSchedule()}
      />,
    );

    const group = screen.getByRole("region", {
      name: /Før samling 1/,
    });
    const row = within(group).getByRole("link", { name: /Praksisrapport/ });
    expect(row.getAttribute("href")).toBe(
      "/student/courses/run-1/temaer/mod-1#del-a2",
    );
    expect(within(row).getByText("Frist 12. des.")).toBeTruthy();
    expect(screen.getByText("20. mars · Elverum")).toBeTruthy();
  });

  it("viser temalisten når ingen temaer er knyttet til en samling", () => {
    render(
      <LearningOverview
        learningPath={learningPath()}
        schedule={routedSchedule()}
      />,
    );

    expect(screen.queryByText(/^Før samling/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Temaer" })).toBeTruthy();
  });
});
