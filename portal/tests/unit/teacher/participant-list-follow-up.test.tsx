import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ParticipantList } from "@/app/teacher/participants/participant-list";
import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";
import { followUpSignal } from "@/features/pace/follow-up";

vi.mock("@/app/teacher/eksamen/actions", () => ({
  recordExamResultAction: vi.fn(),
}));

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
    attendanceMet: false,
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
  it("viser status og grunn, sorterer alvorligst først og filtrerer", () => {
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

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Bo Berg");
    expect(rows[0]).toHaveTextContent("Må følges opp");
    expect(screen.getByTitle(/60 %/)).toBeVisible();
    expect(rows[0]).toHaveTextContent(/kravet er 80 %/);
    expect(rows[1]).toHaveTextContent("I rute");

    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.click(screen.getByRole("button", { name: "Må følges opp (1)" }));
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.queryByText("Ada Åsen")).toBeNull();
    expect(screen.getByRole("button", { name: "Filter (1)" })).toBeVisible();
  });

  it("sorterer på kolonnen, åpner sidefeltet og lukker det med Escape", () => {
    render(
      <ParticipantList
        figuresByEnrollment={{
          a: {
            pensumPercentage: 75,
            pensum: { done: 3, total: 4 },
            practice: {
              loggedMinutes: 120,
              requiredMinutes: 5400,
              approved: false,
            },
            exams: [
              {
                activityId: "dat",
                title: "Demonstration Ability Test (DAT)",
                label: "Ikke registrert",
                tone: "neutral",
                registerHere: true,
                passed: false,
                submissionId: null,
                comment: null,
                deadline: null,
                attempt: null,
                reopen: null,
              },
            ],
          },
          b: {
            pensumPercentage: 25,
            pensum: { done: 1, total: 4 },
            practice: null,
            exams: [],
          },
        }}
        followUpByEnrollment={{}}
        participants={[
          participant("a", "Ada Åsen"),
          participant("b", "Bo Berg"),
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Pensum" }));
    expect(
      screen.getByRole("columnheader", { name: "Pensum" }),
    ).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Bo Berg");

    fireEvent.click(screen.getByText("2 av 90 t"));
    const panel = screen.getByRole("complementary", { name: "Valgt deltaker" });
    expect(panel).toHaveTextContent("Ada Åsen");
    expect(screen.getByRole("heading", { name: "Ada Åsen" })).toHaveFocus();
    expect(screen.getByRole("link", { name: "Profil" })).toHaveAttribute(
      "href",
      "/teacher/participants/a?kurs=run-1",
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByRole("button", { name: "Ada Åsen" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: /^DAT for Ada Åsen/ }));
    // Kurslæreren ser resultatet, men registrerer det ikke.
    expect(screen.getByRole("complementary")).toHaveTextContent(
      "Demonstration Ability Test (DAT)",
    );
    expect(screen.queryByLabelText(/^Begrunnelse/)).toBeNull();
  });
});
