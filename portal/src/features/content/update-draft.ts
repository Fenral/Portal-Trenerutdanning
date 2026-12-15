import {
  ContentDocumentDraft,
  type ContentDocument as ContentDocumentValue,
} from "./document-schema";

/**
 * UU-01: redaktørens verktøy for å RETTE en kladd som stoppes av
 * publiseringsporten. Uten disse feltene var porten en blindvei — meldingen
 * sa «legg til teksting», men ingen kontroll i portalen kunne gjøre det.
 */
export type VideoAccessibilityUpdate = Readonly<{
  /** Blokkens indeks i kladdens blocks-liste. */
  blockIndex: number;
  /** VTT-asset for opplastet video; null fjerner tekstingen. */
  captionsAssetId: string | null;
  /** Redaktørens erklæring for ekstern video. */
  captionsConfirmedAtProvider: boolean;
  hasAudio: boolean;
  /** Tekstalternativ; null fjerner det. */
  transcript: string | null;
}>;

export type DraftTextUpdate = Readonly<{
  currentDocument: unknown;
  heading: string;
  introduction: string;
  format: ContentDocumentValue["format"];
  videoUpdates?: readonly VideoAccessibilityUpdate[];
}>;

export function updateDraftDocument(
  input: DraftTextUpdate,
): ContentDocumentValue {
  // UU-01: kladdschemaet — en kladd uten teksting skal kunne åpnes og
  // lagres, slik at redaktøren faktisk kan rette den. Publiseringen stoppes
  // av publishBlockReason med det strenge schemaet.
  const currentDocument = ContentDocumentDraft.parse(input.currentDocument);
  const headingIndex = currentDocument.blocks.findIndex(
    (block) => block.type === "heading",
  );
  const paragraphIndex = currentDocument.blocks.findIndex(
    (block) => block.type === "paragraph",
  );

  if (headingIndex === -1 || paragraphIndex === -1) {
    throw new Error("Kladden mangler redigerbar tittel eller ingress");
  }

  const videoUpdateByIndex = new Map(
    (input.videoUpdates ?? []).map((update) => [update.blockIndex, update]),
  );

  const blocks = currentDocument.blocks.map((block, index) => {
    if (index === headingIndex && block.type === "heading") {
      return { ...block, text: input.heading.trim() };
    }

    if (index === paragraphIndex && block.type === "paragraph") {
      return { ...block, text: input.introduction.trim() };
    }

    const videoUpdate = videoUpdateByIndex.get(index);
    if (videoUpdate && block.type === "video") {
      return {
        ...block,
        // Teksting som fil gjelder kun opplastet video; leverandørbekreftelse
        // kun ekstern — schemaets regler, håndhevet allerede her.
        captionsAssetId:
          block.provider === "uploaded"
            ? (videoUpdate.captionsAssetId ?? undefined)
            : undefined,
        captionsConfirmedAtProvider:
          block.provider !== "uploaded" &&
          videoUpdate.captionsConfirmedAtProvider
            ? true
            : undefined,
        hasAudio: videoUpdate.hasAudio,
        transcript: videoUpdate.transcript?.trim() || undefined,
      };
    }

    return block;
  });

  return ContentDocumentDraft.parse({
    ...currentDocument,
    format: input.format,
    blocks,
  });
}
