import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
}));

// Vitest kjører uten `globals`, så testing-library rydder ikke selv mellom
// testene — uten dette hoper renderingene seg opp i samme document.
afterEach(cleanup);

import { ThemeView } from "@/features/learning/ThemeView";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { LearningPathPage } from "@/features/studieplan/LearningPathPage";
import { buildStudyPlanView } from "@/features/studieplan/requirements";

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

/** Tema 2 med pensum i Trenerløypa: modul 1 er gjort, modul 2 gjenstår. */
function linkedPath(done = false): StudentLearningPathView {
  const base = mixedPath();
  const lesson = base.activities.find(({ id }) => id === "p1")!;
  const pair = (key: string, title: string, url: string, completed: boolean) =>
    [
      {
        ...lesson,
        id: `${key}-les`,
        title,
        externalUrl: url,
        required: false,
        completed: false,
      },
      {
        ...lesson,
        id: `${key}-svar`,
        title: `Kontrollspørsmål: ${title}`,
        activityType: "quiz" as const,
        completionMode: "quiz_pass" as const,
        pensumActivityId: `${key}-les`,
        completed,
      },
    ] as const;
  const activities = [
    ...pair(
      "grep",
      "Grepet",
      "https://trenerloypa.vercel.app/trener-3/pensum/grepet/",
      true,
    ),
    ...pair("lie", "Lie", "https://example.org/lie/", done),
  ];
  return {
    ...base,
    level: 3,
    modules: [
      {
        ...base.modules[1],
        completedCount: done ? 2 : 1,
        totalCount: 2,
        beforeSessionNumber: 2,
        activities,
      },
    ],
    activities,
  } as StudentLearningPathView;
}

const DIPLOMA = {
  displayName: "Henrik Aas",
  courseTitle: "Trener 3",
  completedOnLabel: "1. desember 2027",
  certificateNumber: "NGF-1",
  downloadUrl: "https://example.org/diplom.pdf",
};

function renderPage(
  learningPath: StudentLearningPathView,
  props: Partial<ComponentProps<typeof LearningPathPage>> = {},
) {
  return render(
    <LearningPathPage
      attendance={null}
      deadlines={new Map()}
      diploma={null}
      learningPath={learningPath}
      openRow={null}
      openThemeId={null}
      practicePlan={null}
      view={buildStudyPlanView(learningPath, null)}
      {...props}
    />,
  );
}

const row = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLDetailsElement>(`#krav-${id} > details`)!;

describe("ThemeView – andre krav enn pensum", () => {
  it("viser «Til vurdering» på aktiviteten studenten har levert", () => {
    const path = learningPath();
    render(<ThemeView learningPath={path} module={path.modules[0]} />);

    const list = screen.getByRole("list", { name: "Innhold i Modul 1" });
    expect(within(list).getByText("Til vurdering")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Læringsløp" }).getAttribute("href"),
    ).toBe("/student/studieplan?kurs=run-1");
  });
});

describe("Læringsløp og Pensum på én side", () => {
  it("viser neste steg øverst og fire lukkede krav, pensum først", () => {
    const { container } = renderPage(linkedPath());

    const next = screen.getByRole("region", { name: "Lie" });
    expect(within(next).getByText("Neste steg")).toBeTruthy();
    expect(
      within(next)
        .getByRole("link", { name: "Spørsmål: Lie" })
        .getAttribute("href"),
    ).toBe("/student/quiz/lie-svar");
    expect(
      within(next)
        .getByRole("link", { name: /^Les pensum: Lie/ })
        .getAttribute("href"),
    ).toBe("/student/courses/run-1/activities/lie-les/open");

    const rows = [...container.querySelectorAll("[id^=krav-]")];
    expect(rows.map(({ id }) => id)).toEqual([
      "krav-pensum",
      "krav-practice",
      "krav-attendance",
      "krav-exams",
    ]);
    expect(rows.some((item) => item.querySelector(":scope > [open]"))).toBe(
      false,
    );
    expect(rows[0].textContent).toContain("1 av 2");
    expect(rows[0].textContent).toContain("1 igjen");
  });

  it("viser modulene som nummererte steg, og kapitlene når man trykker", () => {
    renderPage(linkedPath(), { openRow: "pensum" });

    const path = screen.getByRole("list", { name: "Moduler i Golfteknikk" });
    const steps = within(path).getAllByRole("button");
    expect(steps.map((step) => step.textContent)).toEqual([
      "1Grepet, fullført",
      "2Lie, ikke fullført",
    ]);
    expect(
      screen.queryByRole("list", { name: "Kapitler i Grepet" }),
    ).toBeNull();

    fireEvent.click(steps[0]);
    expect(steps[0].getAttribute("aria-expanded")).toBe("true");
    const chapters = within(
      screen.getByRole("list", { name: "Kapitler i Grepet" }),
    ).getAllByRole("link");
    expect(chapters).toHaveLength(3);
    expect(chapters[1].textContent).toContain("Paradokset");
    // Via portalens egen rute, så åpningen registreres.
    expect(chapters[1].getAttribute("href")).toBe(
      "/student/courses/run-1/activities/grep-les/open?del=paradokset",
    );
    expect(screen.getByRole("link", { name: "Resultat: Grepet" })).toBeTruthy();

    // En side uten kjente kapitler viser bare knappene.
    fireEvent.click(steps[1]);
    expect(screen.queryByRole("list", { name: /^Kapitler i/ })).toBeNull();
    fireEvent.click(steps[1]);
    expect(steps[1].getAttribute("aria-expanded")).toBe("false");
  });

  it("åpner temaet adressen peker på, ellers temaet med neste steg", () => {
    const { container, unmount } = renderPage(linkedPath(true));
    expect(container.querySelector("#tema-mod-2 > [open]")).toBeNull();
    unmount();

    const linked = renderPage(linkedPath(true), { openThemeId: "mod-2" });
    expect(row(linked.container, "pensum").open).toBe(true);
    expect(linked.container.querySelector("#tema-mod-2 > [open]")).toBeTruthy();
    linked.unmount();

    const current = renderPage(linkedPath());
    expect(row(current.container, "pensum").open).toBe(false);
    expect(
      current.container.querySelector("#tema-mod-2 > [open]"),
    ).toBeTruthy();
  });

  it("sier når temaet skal være lest, og fristen når den finnes", () => {
    const { container } = renderPage(linkedPath(), {
      deadlines: new Map([["lie-svar", "12. des."]]),
    });
    expect(
      container.querySelector("#tema-mod-2 summary")?.textContent,
    ).toContain("Før samling 2 · Frist 12. des.");
    expect(screen.getByText("Neste steg · Frist 12. des.")).toBeTruthy();
  });

  it("viser bare pensum når kurset ikke har nivå, og ikke andre aktiviteter", () => {
    const { container } = renderPage(mixedPath());

    expect(container.querySelectorAll("[id^=krav-]")).toHaveLength(1);
    expect(row(container, "pensum").open).toBe(true);
    expect(screen.getByRole("heading", { name: "Balltreff" })).toBeTruthy();
    expect(screen.queryByText("Logg")).toBeNull();
    expect(screen.queryByText("Praksis i klubb")).toBeNull();
  });
});

describe("Læringsløp når noe er fullført", () => {
  it("går videre til praksis når pensum er ferdig", () => {
    const path = linkedPath(true);
    const practice = mixedPath().activities[0];
    const { container } = renderPage({
      ...path,
      activities: [...path.activities, practice],
    });

    expect(row(container, "pensum").textContent).toContain("Fullført");
    expect(
      screen
        .getByRole("link", { name: "Åpne: Praksis i klubb" })
        .getAttribute("href"),
    ).toBe("/student/practice?kurs=run-1");
    expect(screen.queryByText("Alt er fullført")).toBeNull();
  });

  it("har ikke noe neste steg når resten ligger hos andre", () => {
    const path = linkedPath(true);
    const practice = {
      ...mixedPath().activities[0],
      submissionState: "submitted" as const,
    };
    renderPage({ ...path, activities: [...path.activities, practice] });

    expect(screen.queryByText("Neste steg")).toBeNull();
    expect(screen.queryByText("Alt er fullført")).toBeNull();
  });

  it("viser at alt er fullført, med diplomet", () => {
    renderPage(linkedPath(true), { diploma: DIPLOMA });

    const complete = screen.getByRole("region", { name: "Alt er fullført" });
    expect(
      within(complete)
        .getByRole("link", { name: "Last ned diplom" })
        .getAttribute("href"),
    ).toBe(DIPLOMA.downloadUrl);
    expect(screen.queryByText("Neste steg")).toBeNull();
    expect(screen.getByText("4").parentElement?.textContent).toBe(
      "4 av 4 krav fullført",
    );
  });
});
