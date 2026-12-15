import { describe, expect, it } from "vitest";

import {
  asStudentSubmissionState,
  latestSubmissionStateByActivity,
  submissionOutcome,
} from "@/features/learning/submission-state";

describe("asStudentSubmissionState", () => {
  it("leser praksisens to godkjenningsstatuser som samme vedtak", () => {
    // practice_submission_status har «approved_manual»/«approved_auto», ikke
    // «approved». Falt de ut her, sto en godkjent praksisøkt uten vedtak og
    // kunne bli foreslått som studentens neste steg.
    expect(asStudentSubmissionState("approved_manual")).toBe("approved");
    expect(asStudentSubmissionState("approved_auto")).toBe("approved");
  });

  it("slipper ikke gjennom statuser uten vedtak", () => {
    expect(asStudentSubmissionState("draft")).toBeNull();
    expect(asStudentSubmissionState(null)).toBeNull();
  });
});

describe("latestSubmissionStateByActivity", () => {
  it("velger høyeste versjon, uansett radrekkefølge", () => {
    const map = latestSubmissionStateByActivity([
      { activityId: "a1", status: "submitted", version: 2 },
      { activityId: "a1", status: "revision_required", version: 1 },
    ]);

    expect(map.get("a1")).toBe("submitted");
  });

  it("gir samme svar når radene kommer i motsatt rekkefølge", () => {
    const map = latestSubmissionStateByActivity([
      { activityId: "a1", status: "revision_required", version: 1 },
      { activityId: "a1", status: "submitted", version: 2 },
    ]);

    expect(map.get("a1")).toBe("submitted");
  });

  it("bærer et godkjenningsvedtak videre, ikke bare fraværet av venting", () => {
    const map = latestSubmissionStateByActivity([
      { activityId: "a1", status: "revision_required", version: 1 },
      { activityId: "a1", status: "approved", version: 2 },
    ]);

    expect(map.get("a1")).toBe("approved");
  });

  it("bærer «graded» videre — en F skal ikke bli usynlig for læringsflatene", () => {
    const map = latestSubmissionStateByActivity([
      { activityId: "a1", status: "graded", version: 1 },
    ]);

    expect(map.get("a1")).toBe("graded");
  });

  it("holder aktiviteter fra hverandre", () => {
    const map = latestSubmissionStateByActivity([
      { activityId: "a1", status: "submitted", version: 1 },
      { activityId: "a2", status: "revision_required", version: 1 },
    ]);

    expect(map.get("a1")).toBe("submitted");
    expect(map.get("a2")).toBe("revision_required");
  });

  it("ignorerer statuser som ikke venter på noen", () => {
    const map = latestSubmissionStateByActivity([
      { activityId: "a1", status: "draft", version: 1 },
    ]);

    expect(map.size).toBe(0);
  });
});

/**
 * STU-08: rangstigen skal finnes ett sted. Flatene som viser den samme
 * innsendingen (oversikt, studieløp, tidslinje) må lese vedtaket likt — det
 * var nettopp tre uavhengige kopier som lot en F vises som «Klar» ett sted og
 * «Forfalt» et annet.
 */
describe("submissionOutcome", () => {
  it("fullført vinner over alt annet", () => {
    expect(submissionOutcome(true, "graded")).toBe("done");
  });

  it("«approved» uten fullføringsrad er også ferdig", () => {
    expect(submissionOutcome(false, "approved")).toBe("done");
  });

  it("innsendt arbeid ligger hos læreren, ikke hos studenten", () => {
    expect(submissionOutcome(false, "submitted")).toBe("pending_review");
  });

  it("utbedring bæres videre", () => {
    expect(submissionOutcome(false, "revision_required")).toBe(
      "revision_required",
    );
  });

  it("«graded» uten fullføring er en F, ikke manglende innlevering", () => {
    expect(submissionOutcome(false, "graded")).toBe("failed");
  });

  it("uten vedtak sier den ingenting — kalleren avgjør forfalt/kommer", () => {
    expect(submissionOutcome(false, null)).toBeNull();
    expect(submissionOutcome(false, "draft")).toBeNull();
  });
});
