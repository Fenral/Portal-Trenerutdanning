import { describe, expect, it } from "vitest";

import { updateDraftDocument } from "@/features/content/update-draft";

const document = {
  locale: "nb-NO" as const,
  format: "short_page" as const,
  blocks: [
    { type: "heading" as const, level: 2 as const, text: "Ballfluktslover" },
    {
      type: "paragraph" as const,
      text: "Ballens startretning påvirkes av køllebladet.",
    },
    {
      type: "video" as const,
      provider: "trackman" as const,
      url: "https://ondemand.trackmangolf.com/example",
      required: true,
      captionsConfirmedAtProvider: true,
    },
  ],
};

describe("updateDraftDocument", () => {
  it("updates editable text while preserving the remaining structured blocks", () => {
    const result = updateDraftDocument({
      currentDocument: document,
      heading: " Ballens startretning ",
      introduction: " Ny og tydelig forklaring. ",
      format: "scroll_story",
    });

    expect(result).toMatchObject({
      locale: "nb-NO",
      format: "scroll_story",
      blocks: [
        { type: "heading", text: "Ballens startretning" },
        { type: "paragraph", text: "Ny og tydelig forklaring." },
        {
          type: "video",
          provider: "trackman",
          url: "https://ondemand.trackmangolf.com/example",
        },
      ],
    });
  });

  it("lar en kladd med obligatorisk video uten teksting åpnes og lagres (UU-01)", () => {
    const result = updateDraftDocument({
      currentDocument: {
        ...document,
        blocks: [
          document.blocks[0],
          document.blocks[1],
          {
            type: "video",
            provider: "uploaded",
            assetId: "11111111-1111-1111-1111-111111111111",
            required: true,
          },
        ],
      },
      heading: "Tittel",
      introduction: "Ingress",
      format: "short_page",
    });

    expect(result.blocks[2]).toMatchObject({
      type: "video",
      provider: "uploaded",
      required: true,
    });
  });

  it("setter teksting på en opplastet videoblokk via videoUpdates (UU-01)", () => {
    const result = updateDraftDocument({
      currentDocument: {
        ...document,
        blocks: [
          document.blocks[0],
          document.blocks[1],
          {
            type: "video",
            provider: "uploaded",
            assetId: "11111111-1111-1111-1111-111111111111",
            required: true,
          },
        ],
      },
      heading: "Tittel",
      introduction: "Ingress",
      format: "short_page",
      videoUpdates: [
        {
          blockIndex: 2,
          captionsAssetId: "22222222-2222-2222-2222-222222222222",
          captionsConfirmedAtProvider: false,
          hasAudio: true,
          transcript: null,
        },
      ],
    });

    expect(result.blocks[2]).toMatchObject({
      type: "video",
      captionsAssetId: "22222222-2222-2222-2222-222222222222",
      hasAudio: true,
    });
  });

  it("holder leverandørbekreftelse unna opplastet video og VTT unna ekstern", () => {
    const result = updateDraftDocument({
      currentDocument: document,
      heading: "Tittel",
      introduction: "Ingress",
      format: "short_page",
      videoUpdates: [
        {
          blockIndex: 2,
          // Skjemaet kan aldri sende dette for ekstern video, men regelen
          // håndheves uansett: VTT gjelder kun opplastet.
          captionsAssetId: "22222222-2222-2222-2222-222222222222",
          captionsConfirmedAtProvider: true,
          hasAudio: true,
          transcript: null,
        },
      ],
    });

    expect(result.blocks[2]).toMatchObject({
      type: "video",
      provider: "trackman",
      captionsConfirmedAtProvider: true,
    });
    expect(
      (result.blocks[2] as { captionsAssetId?: string }).captionsAssetId,
    ).toBeUndefined();
  });

  it("rejects an invalid current document instead of persisting it", () => {
    expect(() =>
      updateDraftDocument({
        currentDocument: {
          locale: "nb-NO",
          format: "short_page",
          blocks: [{ type: "html", value: "<script>alert(1)</script>" }],
        },
        heading: "Trygg tittel",
        introduction: "Trygg ingress",
        format: "short_page",
      }),
    ).toThrow();
  });

  it("requires an editable heading and paragraph", () => {
    expect(() =>
      updateDraftDocument({
        currentDocument: {
          locale: "nb-NO",
          format: "short_page",
          blocks: [
            {
              type: "video",
              provider: "trackman",
              url: "https://ondemand.trackmangolf.com/example",
              required: true,
              captionsConfirmedAtProvider: true,
            },
          ],
        },
        heading: "Tittel",
        introduction: "Ingress",
        format: "short_page",
      }),
    ).toThrow("Kladden mangler redigerbar tittel eller ingress");
  });
});
