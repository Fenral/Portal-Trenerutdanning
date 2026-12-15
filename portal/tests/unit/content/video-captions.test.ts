import { describe, expect, it } from "vitest";

import {
  ContentDocument,
  ContentDocumentDraft,
} from "@/features/content/document-schema";

function documentWithVideo(video: Record<string, unknown>) {
  return {
    locale: "nb-NO",
    format: "short_page",
    blocks: [
      { type: "heading", level: 2, text: "Fagvideo" },
      {
        type: "paragraph",
        text: "Videoen viser hvordan øvelsen gjennomføres i praksis.",
      },
      video,
    ],
  };
}

const baseVideo = {
  type: "video",
  provider: "uploaded",
  assetId: "11111111-1111-1111-1111-111111111111",
  required: true,
};

describe("UU-01: obligatorisk video krever teksting", () => {
  it("avviser obligatorisk video uten teksting eller tekstalternativ", () => {
    const result = ContentDocument.safeParse(documentWithVideo(baseVideo));

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(JSON.stringify(result.error.issues)).toMatch(/teksting/i);
  });

  it("godtar obligatorisk video med teksting (VTT)", () => {
    const result = ContentDocument.safeParse(
      documentWithVideo({
        ...baseVideo,
        captionsAssetId: "22222222-2222-2222-2222-222222222222",
      }),
    );

    expect(result.success).toBe(true);
  });

  it("godtar transkripsjon KUN når blokka erklærer at videoen er lydløs", () => {
    const withTranscriptOnly = ContentDocument.safeParse(
      documentWithVideo({
        ...baseVideo,
        transcript: "Trinnvis beskrivelse av øvelsen.",
      }),
    );
    expect(withTranscriptOnly.success).toBe(false);

    const declaredSilent = ContentDocument.safeParse(
      documentWithVideo({
        ...baseVideo,
        hasAudio: false,
        transcript: "Trinnvis beskrivelse av det som vises i videoen.",
      }),
    );
    expect(declaredSilent.success).toBe(true);
  });

  it("krever at en lydløs video faktisk har et tekstalternativ", () => {
    const result = ContentDocument.safeParse(
      documentWithVideo({ ...baseVideo, hasAudio: false }),
    );

    expect(result.success).toBe(false);
  });

  it("lar valgfri video publiseres uten teksting", () => {
    const result = ContentDocument.safeParse(
      documentWithVideo({ ...baseVideo, required: false }),
    );

    expect(result.success).toBe(true);
  });
});

describe("UU-01: en mangelfull kladd kan fortsatt åpnes og rettes", () => {
  it("kladdschemaet godtar obligatorisk video uten teksting", () => {
    // Redaktøren må kunne åpne kladden for å rette den; det er
    // publiseringen som skal stoppes, ikke lesingen.
    const result = ContentDocumentDraft.safeParse(documentWithVideo(baseVideo));

    expect(result.success).toBe(true);
  });

  it("kladdschemaet godtar ekstern video uten leverandørbekreftelse", () => {
    const result = ContentDocumentDraft.safeParse(
      documentWithVideo({
        type: "video",
        provider: "trackman",
        url: "https://ondemand.trackmangolf.com/example",
        required: true,
      }),
    );

    expect(result.success).toBe(true);
  });

  it("kladdschemaet avviser fortsatt strukturelt ugyldig innhold", () => {
    const result = ContentDocumentDraft.safeParse({
      locale: "nb-NO",
      format: "short_page",
      blocks: [{ type: "html", value: "<script>alert(1)</script>" }],
    });

    expect(result.success).toBe(false);
  });

  it("publiseringsschemaet avviser fortsatt samme kladd", () => {
    expect(ContentDocument.safeParse(documentWithVideo(baseVideo)).success).toBe(
      false,
    );
  });
});

describe("UU-01: ekstern video kan ikke ha opplastet teksting", () => {
  const externalVideo = {
    type: "video",
    provider: "trackman",
    url: "https://ondemand.trackmangolf.com/example",
    required: true,
  };

  it("avviser captionsAssetId på ekstern video", () => {
    // Avspilleren til TrackMan/YouTube leser aldri vår VTT-fil, så feltet
    // ville gitt falsk trygghet.
    const result = ContentDocument.safeParse(
      documentWithVideo({
        ...externalVideo,
        captionsAssetId: "22222222-2222-2222-2222-222222222222",
      }),
    );

    expect(result.success).toBe(false);
  });

  it("krever bekreftelse fra redaktøren for obligatorisk ekstern video", () => {
    expect(
      ContentDocument.safeParse(documentWithVideo(externalVideo)).success,
    ).toBe(false);

    expect(
      ContentDocument.safeParse(
        documentWithVideo({
          ...externalVideo,
          captionsConfirmedAtProvider: true,
        }),
      ).success,
    ).toBe(true);
  });

  it("avviser leverandørbekreftelse på opplastet video", () => {
    const result = ContentDocument.safeParse(
      documentWithVideo({
        type: "video",
        provider: "uploaded",
        assetId: "11111111-1111-1111-1111-111111111111",
        required: true,
        captionsConfirmedAtProvider: true,
      }),
    );

    expect(result.success).toBe(false);
  });
});
