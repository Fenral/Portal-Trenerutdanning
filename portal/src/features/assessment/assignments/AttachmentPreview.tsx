import { attachmentPreviewKind, formatFileSize } from "./attachment-preview";

import styles from "./AttachmentPreview.module.css";

type Attachment = Readonly<{
  id: string;
  filename: string;
  mimeType: string;
  byteSize: number;
  scanStatus: string;
}>;

function PreviewMedia({
  attachment,
  kind,
}: Readonly<{
  attachment: Attachment;
  kind: NonNullable<ReturnType<typeof attachmentPreviewKind>>;
}>) {
  // Samme rute som nedlastingen, bare inline: den sjekker tilgang og svarer
  // med en kortlevd signert lenke til lagringen.
  const src = `/resources/${attachment.id}`;
  if (kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- signert lagrings-URL bak redirect; next/image kan ikke optimere den
      <img
        alt={`Innlevert bilde: ${attachment.filename}`}
        className={styles.image}
        decoding="async"
        loading="lazy"
        src={src}
      />
    );
  }
  if (kind === "video") {
    return (
      <video
        aria-label={`Innlevert video: ${attachment.filename}`}
        className={styles.video}
        controls
        preload="metadata"
        src={src}
      >
        Nettleseren kan ikke spille av videoen. Last den ned i stedet.
      </video>
    );
  }
  return (
    <iframe
      className={styles.pdf}
      loading="lazy"
      referrerPolicy="no-referrer"
      src={src}
      title={`Innlevert PDF: ${attachment.filename}`}
    />
  );
}

/**
 * Ett vedlegg: navn, størrelse og nedlasting, med forhåndsvisning der
 * filtypen tillater det. Nyeste versjon vises åpen; eldre versjoner ligger
 * lukket, så siden ikke laster alle filene på nytt for hver versjon.
 */
export function AttachmentPreview({
  attachment,
  open,
}: Readonly<{ attachment: Attachment; open: boolean }>) {
  const kind = attachmentPreviewKind(attachment);
  const download = (
    <a
      className={styles.download}
      href={`/resources/${attachment.id}?download=1`}
    >
      Last ned {attachment.filename}
    </a>
  );
  const meta = (
    <span className={styles.meta}>{formatFileSize(attachment.byteSize)}</span>
  );

  if (kind === null) {
    return (
      <div className={styles.file}>
        <div className={styles.fileBar}>
          {download}
          {meta}
          {attachment.scanStatus === "clean" ? null : (
            <span className={styles.meta}>Ikke kontrollert ennå</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <details className={styles.file} open={open}>
      <summary className={styles.summary}>
        <span className={styles.filename}>{attachment.filename}</span>
        {meta}
      </summary>
      <div className={styles.preview}>
        <PreviewMedia attachment={attachment} kind={kind} />
      </div>
      <div className={styles.fileBar}>
        {download}
        {kind === "pdf" ? (
          <a
            className={styles.secondaryLink}
            href={`/resources/${attachment.id}`}
            rel="noopener"
            target="_blank"
          >
            Åpne i ny fane
          </a>
        ) : null}
      </div>
    </details>
  );
}
