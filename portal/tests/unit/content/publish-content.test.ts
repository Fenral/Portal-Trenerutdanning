import { describe, expect, it } from "vitest";

import {
  planPublication,
  publishBlockReason,
} from "@/features/content/publish-content";

describe("planPublication", () => {
  it("requires an explicit change note and creates a new immutable revision", () => {
    expect(
      planPublication({
        currentRevision: 2,
        changeNote: " Oppdatert illustrasjon ",
        hasDraft: true,
      }),
    ).toEqual({
      nextRevision: 3,
      supersedeRevision: 2,
      changeNote: "Oppdatert illustrasjon",
    });
  });

  it("rejects publish without a draft", () => {
    expect(() =>
      planPublication({
        currentRevision: 2,
        changeNote: "Ingen endring",
        hasDraft: false,
      }),
    ).toThrow("Ingen kladd å publisere");
  });

  it("rejects a blank or unhelpful change note", () => {
    expect(() =>
      planPublication({
        currentRevision: null,
        changeNote: "  x ",
        hasDraft: true,
      }),
    ).toThrow("Endringsnotat er påkrevd");
  });
});

describe("publishBlockReason — publiseringsporten (UU-01)", () => {
  const validDraft = {
    locale: "nb-NO",
    format: "short_page",
    blocks: [
      { type: "heading", level: 2, text: "Fagvideo" },
      {
        type: "paragraph",
        text: "Videoen viser hvordan øvelsen gjennomføres i praksis.",
      },
    ],
  };

  it("slipper gjennom en kladd som kan publiseres", () => {
    expect(publishBlockReason(validDraft)).toBeNull();
  });

  it("stopper publisering av obligatorisk video uten teksting", () => {
    const reason = publishBlockReason({
      ...validDraft,
      blocks: [
        ...validDraft.blocks,
        {
          type: "video",
          provider: "uploaded",
          assetId: "11111111-1111-1111-1111-111111111111",
          required: true,
        },
      ],
    });

    expect(reason).not.toBeNull();
    expect(reason).toMatch(/teksting/i);
  });

  it("gir en forståelig norsk grunn, ikke en rå schema-feil", () => {
    // Zods standardmeldinger er engelske («Invalid input: expected …»);
    // repoet setter ingen zod-locale, så alt annet enn våre egne meldinger
    // må erstattes med en norsk generisk tekst.
    const reason = publishBlockReason({ nonsense: true });

    expect(reason).toBeTypeOf("string");
    expect(reason).toMatch(/kladden/i);
    expect(reason).not.toMatch(/invalid|expected|too (big|small)/i);
  });

  it("erstatter engelske zod-feil også for delvis gyldige dokumenter", () => {
    const reason = publishBlockReason({
      ...validDraft,
      locale: "en-US",
    });

    expect(reason).not.toMatch(/invalid|expected/i);
  });

  it("velger den handlingsrettede tekstingsgrunnen foran en tidligere schema-feil", () => {
    // Redaktøren kan bare rette det hen har kontroller for. Når dokumentet
    // både har en generisk schema-feil og en tekstingsfeil, er tekstingen den
    // eneste av dem banneret kan be om at noen faktisk gjør noe med.
    const reason = publishBlockReason({
      ...validDraft,
      blocks: [
        { type: "heading", level: 2, text: "x".repeat(200) },
        validDraft.blocks[1],
        {
          type: "video",
          provider: "uploaded",
          assetId: "11111111-1111-1111-1111-111111111111",
          required: true,
        },
      ],
    });

    expect(reason).toMatch(/teksting/i);
  });

  it("avslutter egne meldinger med punktum, så banneret ikke limer setninger", () => {
    const reason = publishBlockReason({
      ...validDraft,
      blocks: [
        ...validDraft.blocks,
        { type: "video", provider: "youtube", required: false },
      ],
    });

    expect(reason).toMatch(/\.$/);
  });
});
