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
              id: "deadline-p2",
              kind: "deadline",
              title: "Balltreff",
              dateLabel,
              href: "/student/courses/run-1/activities/p2",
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

  it("sender deltakeren tilbake til Studieplan fra et rent krav", () => {
    const path = learningPath();
    render(<ThemeView learningPath={path} module={path.modules[0]} />);

    expect(
      screen.getByRole("link", { name: "Studieplan" }).getAttribute("href"),
    ).toBe("/student/studieplan?kurs=run-1");
  });
});

/** Et løp med pensum, og med andre krav både for seg og i samme tema. */
function mixedPath(): StudentLearningPathView {
  const base = learningPath();
  const [assignment] = base.activities;
  const read = {
    ...assignment,
    id: "p1",
    moduleId: "mod-2",
    moduleTitle: "Golfteknikk",
    title: "Ballflukt",
    activityType: "lesson" as const,
    completionMode: "reach_end" as const,
    submissionState: null,
    completed: true,
  };
  const next = { ...read, id: "p2", title: "Balltreff", completed: false };
  const practice = {
    ...assignment,
    id: "pr1",
    moduleId: "mod-3",
    moduleTitle: "Praksis i klubb",
    title: "Praksis",
    activityType: "practice" as const,
    submissionState: null,
  };
  const mixedIn = { ...assignment, id: "a9", moduleId: "mod-2", title: "Logg" };
  const modules = [
    { ...base.modules[0], id: "mod-3", title: "Praksis i klubb" },
    { ...base.modules[0], id: "mod-2", title: "Golfteknikk", totalCount: 3 },
    { ...base.modules[0], title: "Eksamen" },
  ];
  return {
    ...base,
    modules: [
      { ...modules[0], activities: [practice] },
      { ...modules[1], completedCount: 1, activities: [read, next, mixedIn] },
      modules[2],
    ],
    activities: [practice, read, next, mixedIn, ...base.activities],
    nextActivity: practice,
  };
}

describe("LearningOverview – bare pensum", () => {
  it("viser ikke temaer som bare er praksis eller eksamen", () => {
    render(
      <LearningOverview learningPath={mixedPath()} schedule={schedule(null)} />,
    );

    const links = within(
      screen.getByRole("region", { name: "Temaer" }),
    ).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe(
      "/student/courses/run-1/temaer/mod-2",
    );
    expect(within(links[0]).getByText("Ikke fullført")).toBeTruthy();
    expect(within(links[0]).getByText("1 av 2")).toBeTruthy();
    expect(screen.queryByText(/Praksis|Eksamen|Krav for/)).toBeNull();
  });

  it("teller bare pensum i framdriften", () => {
    render(
      <LearningOverview learningPath={mixedPath()} schedule={schedule(null)} />,
    );

    expect(
      screen
        .getByRole("progressbar", { name: "Fremdrift i pensum" })
        .getAttribute("aria-valuenow"),
    ).toBe("50");
  });

  it("foreslår neste pensum, selv om praksis er neste krav i løpet", () => {
    render(
      <LearningOverview learningPath={mixedPath()} schedule={schedule(null)} />,
    );

    expect(screen.getByRole("heading", { name: "Balltreff" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Praksis" })).toBeNull();
  });

  it("sier at pensum er fullført selv om andre krav gjenstår", () => {
    const path = mixedPath();
    const done = path.modules.map((module) => ({
      ...module,
      activities: module.activities.map((activity) => ({
        ...activity,
        completed: activity.activityType === "lesson",
      })),
    }));
    render(
      <LearningOverview
        learningPath={{ ...path, modules: done }}
        schedule={schedule(null)}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Alt pensum er fullført" }),
    ).toBeTruthy();
  });

  it("viser bare pensumdelene inne i et blandet tema", () => {
    const path = mixedPath();
    render(<ThemeView learningPath={path} module={path.modules[1]} />);

    expect(screen.getByRole("heading", { name: "Balltreff" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Logg" })).toBeNull();
    expect(screen.queryByText("Neste tema")).toBeNull();
  });
});

describe("LearningOverview – STU-02", () => {
  it("viser gjeldende frist på neste-steg-kortet", () => {
    render(
      <LearningOverview
        learningPath={mixedPath()}
        schedule={schedule("12. des.")}
      />,
    );

    expect(screen.getByText("Frist 12. des.")).toBeTruthy();
  });

  it("sier ikke «Frist» når aktiviteten ikke har noen", () => {
    render(
      <LearningOverview learningPath={mixedPath()} schedule={schedule(null)} />,
    );

    expect(screen.queryByText(/^Frist /)).toBeNull();
  });
});

describe("LearningOverview – samlingsruta", () => {
  function routedPath(): StudentLearningPathView {
    const base = mixedPath();
    return {
      ...base,
      modules: base.modules.map((module) =>
        module.id === "mod-2" ? { ...module, beforeSessionNumber: 1 } : module,
      ),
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
    const row = within(group).getByRole("link", { name: /Balltreff/ });
    expect(row.getAttribute("href")).toBe(
      "/student/courses/run-1/temaer/mod-2#del-p2",
    );
    expect(within(row).getByText("Frist 12. des.")).toBeTruthy();
    expect(screen.getByText("20. mars · Elverum")).toBeTruthy();
  });

  it("viser temalisten når ingen temaer er knyttet til en samling", () => {
    render(
      <LearningOverview
        learningPath={mixedPath()}
        schedule={routedSchedule()}
      />,
    );

    expect(screen.queryByText(/^Før samling/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Temaer" })).toBeTruthy();
  });
});
