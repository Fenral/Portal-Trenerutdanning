import { describe, expect, it } from "vitest";

import {
  buildCalendar,
  calendarFileName,
  escapeText,
  foldLine,
  formatUtc,
} from "@/features/calendar/ics";

describe("kalenderfil", () => {
  it("lager en gyldig kalender med samling og frist", () => {
    const body = buildCalendar({
      name: "Trener 2 · 2027",
      now: new Date("2026-12-20T12:00:00Z"),
      events: [
        {
          uid: "samling-1@trenerutdanning",
          title: "Samling 1",
          start: new Date("2027-02-07T08:00:00Z"),
          end: new Date("2027-02-07T15:00:00Z"),
          location: "Oslo GK, Bogstad",
        },
        {
          uid: "frist-1@trenerutdanning",
          title: "Frist: Periodeplan",
          start: new Date("2027-03-01T22:59:00Z"),
        },
      ],
    });
    const lines = body.split("\r\n");
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines).toContain("DTSTART:20270207T080000Z");
    expect(lines).toContain("DTEND:20270207T150000Z");
    expect(lines).toContain("LOCATION:Oslo GK\\, Bogstad");
    expect(lines.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(2);
    expect(body.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escaper tegn og bryter lange linjer", () => {
    expect(escapeText("a;b,c\nd\\")).toBe("a\\;b\\,c\\nd\\\\");
    const folded = foldLine(`SUMMARY:${"å".repeat(60)}`);
    for (const part of folded.split("\r\n")) {
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, "")).toBe(`SUMMARY:${"å".repeat(60)}`);
  });

  it("formaterer UTC og lager trygge filnavn", () => {
    expect(formatUtc(new Date("2027-01-02T03:04:05.678Z"))).toBe(
      "20270102T030405Z",
    );
    expect(calendarFileName("Trener 1 · Fana GK")).toBe("trener-1-fana-gk.ics");
    expect(calendarFileName("Ålesund – Ørsta")).toBe("alesund-orsta.ics");
  });
});
