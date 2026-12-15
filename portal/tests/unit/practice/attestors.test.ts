import { describe, expect, it } from "vitest";

import { parseAttestorInput } from "@/features/practice/attestors";

const valid = {
  fullName: "Kari Nordmann",
  mobile: "+47 912 34 567",
  email: "kari@klubben.no",
};

describe("parseAttestorInput", () => {
  it("godtar et gyldig attestantfelt og normaliserer mobilnummeret", () => {
    const result = parseAttestorInput(valid);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.mobile).toBe("+4791234567");
    expect(result.value.email).toBe("kari@klubben.no");
    expect(result.value.fullName).toBe("Kari Nordmann");
  });

  it("krever navn med minst to tegn", () => {
    const result = parseAttestorInput({ ...valid, fullName: "K" });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.fullName).toMatch(/navn/i);
  });

  it("avviser e-post uten gyldig form og forklarer hva som mangler", () => {
    const result = parseAttestorInput({ ...valid, email: "kari(at)klubben" });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.email).toMatch(/e-post/i);
  });

  it("avviser mobilnummer som er for kort", () => {
    const result = parseAttestorInput({ ...valid, mobile: "1234" });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.mobile).toMatch(/mobil/i);
  });

  it("avviser mobilnummer med bokstaver", () => {
    const result = parseAttestorInput({ ...valid, mobile: "91B34567" });

    expect(result.ok).toBe(false);
  });

  it("normaliserer e-post til små bokstaver uten omkringliggende mellomrom", () => {
    const result = parseAttestorInput({
      ...valid,
      email: "  Kari@Klubben.NO ",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.email).toBe("kari@klubben.no");
  });

  it("samler alle feilene i stedet for å stoppe ved den første", () => {
    const result = parseAttestorInput({
      fullName: "",
      mobile: "x",
      email: "y",
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual([
      "email",
      "fullName",
      "mobile",
    ]);
  });
});
