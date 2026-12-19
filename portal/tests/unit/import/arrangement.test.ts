import { describe, expect, it } from "vitest";

import {
  arrangementIdFromFileName,
  checkArrangement,
  normalizeArrangementId,
} from "@/features/import/arrangement";

describe("arrangementIdFromFileName", () => {
  it("leser tallet etter attendees", () => {
    expect(arrangementIdFromFileName("attendees-215478-2026-12-19.xlsx")).toBe(
      "215478",
    );
    expect(arrangementIdFromFileName("Attendees_215478 (1).xlsx")).toBe(
      "215478",
    );
  });

  it("finner et frittstående tall, men ikke en dato", () => {
    expect(arrangementIdFromFileName("eksport 2026-12-19 215478.xlsx")).toBe(
      "215478",
    );
    expect(arrangementIdFromFileName("eksport-20261219.xlsx")).toBeNull();
  });

  it("gir null når filnavnet ikke har noe tall", () => {
    expect(
      arrangementIdFromFileName("testliste-trener1-fiktiv.xlsx"),
    ).toBeNull();
  });
});

describe("normalizeArrangementId", () => {
  it("godtar bare sifre", () => {
    expect(normalizeArrangementId(" 215478 ")).toBe("215478");
    expect(normalizeArrangementId("")).toBeNull();
    expect(normalizeArrangementId("21a")).toBeUndefined();
    expect(normalizeArrangementId("1234567890123")).toBeUndefined();
  });
});

describe("checkArrangement", () => {
  const base = {
    courseTitle: "Trener 1 · Oslo GK",
    otherCourseTitle: null,
  };

  it("avviser en fil fra et annet arrangement enn kurset", () => {
    const result = checkArrangement({
      ...base,
      fileArrangementId: "215478",
      courseArrangementId: "111111",
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toMatch(/111111.*215478/);
  });

  it("avviser når et annet kurs har arrangementet", () => {
    const result = checkArrangement({
      ...base,
      fileArrangementId: "215478",
      courseArrangementId: null,
      otherCourseTitle: "Trener 1 · Fana GK",
    });
    expect(!result.ok && result.message).toMatch(/Fana GK/);
  });

  it("lagrer ID-en første gang og godtar samme ID senere", () => {
    expect(
      checkArrangement({
        ...base,
        fileArrangementId: "215478",
        courseArrangementId: null,
      }),
    ).toEqual({ ok: true, store: true });
    expect(
      checkArrangement({
        ...base,
        fileArrangementId: "215478",
        courseArrangementId: "215478",
      }),
    ).toEqual({ ok: true, store: false });
    expect(
      checkArrangement({
        ...base,
        fileArrangementId: null,
        courseArrangementId: "215478",
      }),
    ).toEqual({ ok: true, store: false });
  });
});
