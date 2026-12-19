import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ParticipantList } from "@/app/teacher/participants/participant-list";
import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";
import { followUpSignal } from "@/features/pace/follow-up";

afterEach(cleanup);

function participant(
  enrollmentId: string,
  studentName: string,
): TeacherParticipantListItem {
  return {
    enrollmentId,
    courseRunId: "run-1",
    studentName,
    clubName: "Klubb",
    courseTitle: "Trener 2",
    status: "active",
    progressPercentage: 77,
    attendancePercentage: 100,
    attendanceRawRatio: 1,
    attendanceRecordedSessionCount: 3,
    modules: [],
  };
}

const NOW = new Date("2026-12-19T12:00:00Z");
const base = {
  attendance: { rawRatio: 1, displayPercentage: 100, recordedSessionCount: 3 },
  overdueDeadlines: [],
  practice: [],
  plan: null,
  now: NOW,
};

describe("ParticipantList med oppfølgingssignal", () => {
  it("viser grunnen ved merket, sorterer alvorligst først og filtrerer", () => {
    render(
      <ParticipantList
        followUpByEnrollment={{
          a: followUpSignal(base),
          b: followUpSignal({
            ...base,
            attendance: {
              rawRatio: 0.6,
              displayPercentage: 60,
              recordedSessionCount: 3,
            },
          }),
        }}
        participants={[
          participant("a", "Ada Åsen"),
          participant("b", "Bo Berg"),
        ]}
      />,
    );

    const rows = screen.getAllByRole("link");
    expect(rows[0]).toHaveTextContent("Bo Berg");
    expect(rows[0]).toHaveTextContent("Må følges opp");
    expect(rows[0]).toHaveTextContent("Oppmøte 60 %");
    expect(rows[0]).toHaveAccessibleName(/kravet er 80 %/);
    expect(rows[1]).toHaveTextContent("I rute");

    fireEvent.click(screen.getByLabelText("Bare de som må følges opp (1)"));
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByText("Ada Åsen")).toBeNull();
  });
});
