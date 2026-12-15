import { describe, expect, it } from "vitest";

import { matchesName } from "@/features/courses/name-search";

describe("matchesName", () => {
  it("finner på fornavn og etternavn", () => {
    expect(matchesName("Amalie Solberg", "amalie")).toBe(true);
    expect(matchesName("Amalie Solberg", "solberg")).toBe(true);
  });

  it("bryr seg ikke om store bokstaver", () => {
    expect(matchesName("Amalie Solberg", "AMALIE")).toBe(true);
  });

  it("finner norske navn skrevet uten æ, ø og å", () => {
    // Den som har det travelt skriver «roed», ikke «Røed».
    expect(matchesName("Camilla Røed", "roed")).toBe(true);
    expect(matchesName("Bjørn Åsen", "bjorn")).toBe(true);
    expect(matchesName("Bjørn Åsen", "asen")).toBe(true);
    expect(matchesName("Særlig Ærlig", "saerlig")).toBe(true);
  });

  it("treffer på ordstart, ikke midt i ordet", () => {
    expect(matchesName("Fredrikke Dahl", "fred")).toBe(true);
    expect(matchesName("Fredrikke Dahl", "rikke")).toBe(false);
  });

  it("finner på fullt navn, ikke bare ett ord", () => {
    // SOL #26: å skrive hele navnet er den mest naturlige måten å søke på.
    expect(matchesName("Amalie Solberg", "amalie solberg")).toBe(true);
    expect(matchesName("Amalie Solberg", "Amalie Solberg")).toBe(true);
  });

  it("bryr seg ikke om rekkefølgen på søkeordene", () => {
    expect(matchesName("Amalie Solberg", "solberg amalie")).toBe(true);
  });

  it("krever at alle søkeordene treffer", () => {
    expect(matchesName("Amalie Solberg", "amalie dahl")).toBe(false);
  });

  it("viser alle når søket er tomt", () => {
    expect(matchesName("Amalie Solberg", "")).toBe(true);
    expect(matchesName("Amalie Solberg", "   ")).toBe(true);
  });

  it("gir ingen treff på et navn som ikke finnes", () => {
    expect(matchesName("Amalie Solberg", "trond")).toBe(false);
  });
});
