import Image from "next/image";
import type { CSSProperties } from "react";

import type { DiplomaCardData } from "./diploma-card-data";
import { diplomaTemplateForCourse } from "./generate-diploma";

import styles from "./DiplomaPreview.module.css";

/** Høyden på A4 i punkt; malene oppgir plasseringen nedenfra i samme mål. */
const PAGE_HEIGHT = 841.89;

function fromBottom(y: number): CSSProperties {
  return { bottom: `${(y / PAGE_HEIGHT) * 100}%` };
}

/** Diplomet slik det ser ut i PDF-en, innrammet på Hjem. */
export function DiplomaPreview({
  diploma,
}: Readonly<{ diploma: DiplomaCardData }>) {
  const template = diplomaTemplateForCourse(diploma.courseTitle);
  return (
    <a
      aria-label={`Diplom for ${diploma.courseTitle}`}
      className={styles.frame}
      href={diploma.downloadUrl}
    >
      <span className={styles.sheet}>
        <Image
          alt=""
          fill
          priority
          sizes="(max-width: 40rem) 80vw, 20rem"
          src={`/diplomas/${template.filename}`}
        />
        <strong style={fromBottom(template.recipientY)}>
          {diploma.displayName}
        </strong>
        <span
          className={styles.date}
          style={fromBottom(template.completedDateY)}
        >
          {diploma.completedOnLabel}
        </span>
      </span>
    </a>
  );
}
