import { describe, expect, it } from "vitest";

import {
  buildCourseTimeline,
  sessionDateLabel,
  sessionScheduleLabel,
} from "@/features/learning/course-timeline";

const now = new Date("2026-09-01T10:00:00Z");

const sessions = [
  {
    id: "s1",
    title: "Samling 1",
    startsAt: new Date("2026-02-15T08:00:00Z"),
    endsAt: new Date("2026-02-15T16:00:00Z"),
  },
  {
    id: "s2",
    title: "Samling 2",
    startsAt: new Date("2026-03-13T08:00:00Z"),
    endsAt: new Date("2026-03-15T16:00:00Z"),
  },
  {
    id: "s4",
    title: "Samling 4",
    startsAt: new Date("2026-09-20T08:00:00Z"),
    endsAt: new Date("2026-09-20T16:00:00Z"),
  },
];

describe("sessionDateLabel · perioder som krysser måned og år", () => {
  it("tar med startmåneden når perioden krysser en måned", () => {
    // Kurskjøringen Trener 1 · Fana GK: 24. april–13. september 2026.
    expect(
      sessionDateLabel(
        new Date("2026-04-24T12:00:00Z"),
        new Date("2026-09-13T12:00:00Z"),
        now,
      ),
    ).toBe("24. apr.–13. sep.");
  });

  it("tar med begge årene når perioden krysser et årsskifte", () => {
    expect(
      sessionDateLabel(
        new Date("2026-02-15T12:00:00Z"),
        new Date("2027-03-21T12:00:00Z"),
        now,
      ),
    ).toBe("15. feb. 2026–21. mars 2027");
  });

  it("beholder dag-til-dag-formen innen samme måned", () => {
    expect(
      sessionDateLabel(
        new Date("2026-03-13T12:00:00Z"),
        new Date("2026-03-15T12:00:00Z"),
        now,
      ),
    ).toBe("13.–15. mars");
  });
});

describe("sessionScheduleLabel", () => {
  it("adds weekday and Oslo time range for a single-day session", () => {
    expect(
      sessionScheduleLabel(
        new Date("2026-09-20T09:00:00+02:00"),
        new Date("2026-09-20T16:00:00+02:00"),
        now,
      ),
    ).toBe("søn 20. sep. · 09:00–16:00");
  });

  it("keeps the date range without weekday for multi-day sessions", () => {
    expect(
      sessionScheduleLabel(
        new Date("2026-03-13T09:00:00+01:00"),
        new Date("2026-03-15T16:00:00+01:00"),
        now,
      ),
    ).toBe("13.–15. mars · 09:00–16:00");
  });

  it("appends the year when the session is in another year", () => {
    expect(
      sessionScheduleLabel(
        new Date("2027-02-07T09:00:00+01:00"),
        new Date("2027-02-07T16:00:00+01:00"),
        now,
      ),
    ).toBe("søn 7. feb. 2027 · 09:00–16:00");
  });
});

describe("buildCourseTimeline", () => {
  it("sorts sessions and deadlines by date and places the now marker", () => {
    const view = buildCourseTimeline(
      sessions,
      [
        {
          activityId: "a1",
          title: "Innlevering 1",
          deadline: new Date("2026-08-20T22:00:00Z"),
          completed: true,
        },
      ],
      now,
    );

    expect(view.events.map((event) => event.id)).toEqual([
      "session-s1",
      "session-s2",
      "deadline-a1",
      "session-s4",
    ]);
    expect(view.nowIndex).toBe(3);
  });

  it("marks past sessions done, future upcoming and missed deadlines overdue", () => {
    const view = buildCourseTimeline(
      sessions,
      [
        {
          activityId: "a1",
          title: "Innlevering 1",
          deadline: new Date("2026-08-20T22:00:00Z"),
          completed: false,
        },
      ],
      now,
    );

    const states = Object.fromEntries(
      view.events.map((event) => [event.id, event.state]),
    );
    expect(states["session-s1"]).toBe("done");
    expect(states["session-s4"]).toBe("upcoming");
    expect(states["deadline-a1"]).toBe("overdue");
  });

  it("formats single-day and multi-day dates in Norwegian", () => {
    const view = buildCourseTimeline(sessions, [], now);
    const labels = Object.fromEntries(
      view.events.map((event) => [event.id, event.dateLabel]),
    );
    expect(labels["session-s1"]).toBe("15. feb.");
    expect(labels["session-s2"]).toBe("13.–15. mars");
  });

  it("links deadlines to the assignment and sessions to anchors", () => {
    const view = buildCourseTimeline(
      sessions,
      [
        {
          activityId: "a1",
          title: "Innlevering 1",
          deadline: new Date("2026-11-01T22:00:00Z"),
          completed: false,
        },
      ],
      now,
    );

    const hrefs = Object.fromEntries(
      view.events.map((event) => [event.id, event.href]),
    );
    expect(hrefs["deadline-a1"]).toBe("/student/assignments/a1");
    expect(hrefs["session-s1"]).toBe("/student/sessions#session-s1");
  });
});

describe("buildCourseTimeline · innsendt arbeid", () => {
  const submittedPastDeadline = {
    activityId: "a1",
    title: "Innlevering 1",
    deadline: new Date("2026-08-20T22:00:00Z"),
    completed: false,
  };

  it("viser innsendt arbeid som til vurdering, ikke som forfalt", () => {
    const view = buildCourseTimeline(
      sessions,
      [{ ...submittedPastDeadline, submissionState: "submitted" as const }],
      now,
    );

    const event = view.events.find((item) => item.id === "deadline-a1");
    expect(event?.state).toBe("pending_review");
  });

  it("skiller arbeid som må utbedres fra forfalt arbeid", () => {
    const view = buildCourseTimeline(
      sessions,
      [
        {
          ...submittedPastDeadline,
          submissionState: "revision_required" as const,
        },
      ],
      now,
    );

    const event = view.events.find((item) => item.id === "deadline-a1");
    expect(event?.state).toBe("revision_required");
  });

  it("lar fullført arbeid vinne over innsendt", () => {
    const view = buildCourseTimeline(
      sessions,
      [
        {
          ...submittedPastDeadline,
          completed: true,
          submissionState: "submitted" as const,
        },
      ],
      now,
    );

    expect(view.events.find((item) => item.id === "deadline-a1")?.state).toBe(
      "done",
    );
  });
});

describe("buildCourseTimeline · arbeidskrav uten frist", () => {
  it("holder krav uten dato utenfor tidsaksen og samler dem for seg", () => {
    const view = buildCourseTimeline(
      sessions,
      [
        {
          activityId: "p1",
          title: "Praksistimer",
          deadline: null,
          completed: false,
          href: "/student/practice",
        },
      ],
      now,
    );

    expect(view.events.map((event) => event.id)).not.toContain(
      "requirement-p1",
    );
    expect(view.undated.map((event) => event.id)).toEqual(["requirement-p1"]);
    expect(view.undated[0]?.href).toBe("/student/practice");
    expect(view.undated[0]?.state).toBe("upcoming");
  });

  it("bruker oppgitt href for arbeidskrav som ikke er innleveringer", () => {
    const view = buildCourseTimeline(
      sessions,
      [
        {
          activityId: "q1",
          title: "Kunnskapsprøve",
          deadline: new Date("2026-10-01T22:00:00Z"),
          completed: false,
          href: "/student/quiz/q1",
        },
      ],
      now,
    );

    expect(view.events.find((item) => item.id === "deadline-q1")?.href).toBe(
      "/student/quiz/q1",
    );
  });
});

describe("buildCourseTimeline · lenkemål for samlinger", () => {
  it("lar kalleren peke samlinger mot en annen flate", () => {
    const view = buildCourseTimeline(sessions, [], now, {
      sessionHref: (id) => `/teacher/sessions#session-${id}`,
    });

    expect(view.events.find((item) => item.id === "session-s1")?.href).toBe(
      "/teacher/sessions#session-s1",
    );
  });
});
