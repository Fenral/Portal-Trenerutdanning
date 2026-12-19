/**
 * Hvilke innleverte filer læreren kan se rett på siden, uten å laste ned.
 *
 * Eksplisitt tillatelsesliste, ikke «alt som begynner på image/»: SVG og HTML
 * kan bære skript og vises aldri inline, selv om lagringen i dag ikke tar
 * imot dem. Office-filer har ingen forhåndsvisning i nettleseren og lastes
 * ned som før.
 *
 * Bare filer som er skannet rene (`scan_status = 'clean'`) forhåndsvises.
 * Databasen godtar i dag bare rene filer som vedlegg, men visningen skal
 * ikke bygge på at det alltid er sant.
 */
export type AttachmentPreviewKind = "pdf" | "image" | "video";

const PREVIEW_BY_MIME: Readonly<Record<string, AttachmentPreviewKind>> = {
  "application/pdf": "pdf",
  "image/jpeg": "image",
  "image/png": "image",
  "video/mp4": "video",
  // Video rett fra iPhone. Safari spiller alle; Chrome og Edge spiller de
  // fleste (H.264). Nedlastingslenken står uansett ved siden av.
  "video/quicktime": "video",
};

export function attachmentPreviewKind(
  attachment: Readonly<{ mimeType: string; scanStatus: string }>,
): AttachmentPreviewKind | null {
  if (attachment.scanStatus !== "clean") return null;
  return PREVIEW_BY_MIME[attachment.mimeType] ?? null;
}

export function formatFileSize(byteSize: number): string {
  if (byteSize < 1024 * 1024) {
    return `${Math.max(1, Math.round(byteSize / 1024))} kB`;
  }
  return `${(byteSize / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
