import { describe, expect, it } from "vitest";

import { parseLecturerInput } from "@/features/learning/session-people";
import { parsePresentationUrl } from "@/features/learning/session-presentations";

const PER = {
  name: " Per Putt ",
  consent: true,
  phone: "912 34 567",
  email: "Per@Example.com",
};

describe("underviser", () => {
  it("lagres med kontaktinfo når underviseren har sagt ja", () => {
    expect(parseLecturerInput(PER)).toEqual({
      name: "Per Putt",
      contact_consent: true,
      phone: "912 34 567",
      email: "per@example.com",
    });
  });

  it("lagres uten kontaktinfo når svaret er nei, også om den er skrevet inn", () => {
    expect(parseLecturerInput({ ...PER, consent: false })).toEqual({
      name: "Per Putt",
      contact_consent: false,
      phone: null,
      email: null,
    });
  });

  it.each([{ name: "P" }, { phone: "ring meg" }, { email: "per@" }])(
    "avvises med %o",
    (change) => {
      expect(parseLecturerInput({ ...PER, ...change })).toBeNull();
    },
  );
});

describe("presentasjonslenke", () => {
  const standard = "https://example.com/standard";

  it("følger standarden når feltet er tomt eller uendret", () => {
    expect(parsePresentationUrl(" ", standard)).toBeNull();
    expect(parsePresentationUrl(standard, standard)).toBeNull();
  });

  it("legger på https når det mangler", () => {
    expect(parsePresentationUrl("example.com/a", null)).toBe(
      "https://example.com/a",
    );
  });

  it.each(["http://example.com/a", "javascript:alert(1)", "https://a b.no"])(
    "avviser %s",
    (url) => {
      expect(parsePresentationUrl(url, null)).toBeUndefined();
    },
  );
});
