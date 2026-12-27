import { describe, expect, it } from "vitest";

import { readYouthDriveList } from "@/features/import/youth-drive-list";

describe("readYouthDriveList", () => {
  it("reads e-mails from the Checkin export and tolerates other columns", () => {
    expect(
      readYouthDriveList([
        ["Ordre", "Navn", "E-post", "T-skjorte"],
        ["1", "Ola Hansen", " Ola@Klubb.no ", "M"],
        ["2", "Ola Hansen", "ola@klubb.no", "M"],
        ["3", "Uten Adresse", "", "L"],
        ["", "", "", ""],
      ]),
    ).toEqual({
      rows: [{ email: "ola@klubb.no", name: "Ola Hansen" }],
      invalid: 1,
    });
  });

  it("joins first and last name", () => {
    expect(
      readYouthDriveList([
        ["Fornavn", "Etternavn", "E-post"],
        ["Kari", "Nordmann", "kari@klubb.no"],
      ]).rows[0].name,
    ).toBe("Kari Nordmann");
  });

  it("refuses a file without an e-mail column", () => {
    expect(() => readYouthDriveList([["Navn"], ["Ola"]])).toThrow("e-post");
    expect(() => readYouthDriveList([])).toThrow("e-post");
  });
});
