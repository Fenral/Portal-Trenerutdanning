import { describe, expect, it } from "vitest";

import {
  cancelNotice,
  changeNotice,
  sessionDraftFrom,
  validateSession,
  type SessionInput,
} from "@/features/courses/session-changes";
import { suggestedHours } from "@/features/courses/season";

const now = new Date("2027-01-10T12:00:00Z");
const session: SessionInput = {
  title: "Samling 1",
  startsAt: "2027-05-28T07:00:00Z",
  endsAt: "2027-05-30T14:00:00Z",
  location: "Oslo GK",
  type: "regular",
  required: true,
};

describe("samlingsendringer", () => {
  it("går fra lagret tid til skjema og tilbake, sommer og vinter", () => {
    for (const startsAt of ["2027-05-28T07:00:00Z", "2027-02-05T08:00:00Z"]) {
      const stored = {
        ...session,
        startsAt,
        endsAt: new Date(Date.parse(startsAt) + 3_600_000).toISOString(),
      };
      const draft = sessionDraftFrom(stored);
      expect(draft.startsAt).toBe("09:00");
      const back = validateSession(draft);
      expect(back.ok && Date.parse(back.value.startsAt)).toBe(
        Date.parse(startsAt),
      );
    }
  });

  it("foreslår 7 timer per dag, og viser timene som gjelder i dag", () => {
    // Tre dager uten satte timer teller 7 i dag; forslaget er 21.
    const old = sessionDraftFrom(session);
    expect(old.hours).toBe("7");
    expect(suggestedHours(old)).toBe(21);
    expect(sessionDraftFrom({ ...session, hours: 18 }).hours).toBe("18");

    const untouched = { ...old, hours: undefined };
    const saved = validateSession(untouched);
    expect(saved.ok && saved.value.hours).toBe(21);
    const webinar = validateSession({
      ...untouched,
      endsOn: untouched.startsOn,
      startsAt: "18:00",
      endsAt: "19:30",
    });
    expect(webinar.ok && webinar.value.hours).toBe(2);
  });

  it("avviser timer som ikke er et helt tall fra 1 til 99", () => {
    const draft = sessionDraftFrom(session);
    for (const hours of ["", "0", "100", "7,5", "-3"]) {
      expect(validateSession({ ...draft, hours }).ok).toBe(false);
    }
  });

  it("avviser slutt før start og manglende tid", () => {
    const draft = sessionDraftFrom(session);
    expect(validateSession({ ...draft, endsOn: "2027-05-27" }).ok).toBe(false);
    expect(validateSession({ ...draft, startsAt: "" }).ok).toBe(false);
  });

  it("sier fra om ny tid og nytt sted med det gamle", () => {
    const notice = changeNotice(
      session,
      {
        ...session,
        startsAt: "2027-06-04T07:00:00Z",
        endsAt: "2027-06-06T14:00:00Z",
        location: "Losby GK",
      },
      now,
    );
    expect(notice?.title).toBe("Ny tid og nytt sted: Samling 1");
    expect(notice?.body).toContain("fredag 4. juni 2027 kl. 09:00");
    expect(notice?.body).toContain("Sted: Losby GK");
    expect(notice?.body).toContain("Tidligere: fredag 28. mai 2027");
    expect(notice?.body).toContain("Oslo GK");
  });

  it("er stille når bare tittelen endres eller samlingen er over", () => {
    expect(changeNotice(session, { ...session, title: "Vår" }, now)).toBeNull();
    expect(
      changeNotice(
        session,
        { ...session, location: "Losby GK" },
        new Date("2028-01-01T00:00:00Z"),
      ),
    ).toBeNull();
  });

  it("holder tavletittelen under 120 tegn og tar med begrunnelsen", () => {
    const notice = cancelNotice(
      { ...session, title: "S".repeat(120) },
      "For få påmeldte.",
    );
    expect(notice.title.length).toBeLessThanOrEqual(120);
    expect(notice.body).toContain("For få påmeldte.");
  });
});
