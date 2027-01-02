import type { CourseRunView } from "@/features/courses/portfolio";
import {
  REPORT_TYPES,
  reportDefinitions,
} from "@/features/reporting/definitions";
import { nifCourseIdsForTemplate } from "@/features/reporting/nif-report-data";

import styles from "./page.module.css";

/**
 * Kursrapportene for én kursgjennomføring: hver rapporttype som Excel og
 * PDF, og NIF-årsrapporten. «Trener 1 per kurssted» står ikke her, fordi
 * Trener 1-statistikken dekker den på tvers av kursene.
 */
const COURSE_REPORT_TYPES = REPORT_TYPES.filter(
  (type) => type !== "t1_location_distribution",
);

export function courseLabel(course: CourseRunView): string {
  return `${course.title} ${course.displayYear}${course.locationName ? ` ${course.locationName}` : ""}`;
}

export function CourseReportPanel({ course }: { course: CourseRunView }) {
  const label = courseLabel(course);
  const nifIds = nifCourseIdsForTemplate(course.templateCode);

  return (
    <ul className={styles.reportTypeList}>
      {COURSE_REPORT_TYPES.map((type) => {
        const definition = reportDefinitions[type];
        return (
          <li className={styles.reportTypeRow} key={type}>
            <span className={styles.reportTypeLabel}>{definition.label}</span>
            <span className={styles.formatLinks}>
              <a
                aria-label={`${definition.label} for ${label} som Excel`}
                className="ds-button"
                data-variant="secondary"
                href={`/api/reports/${type}/${course.id}?format=xlsx`}
              >
                Excel
              </a>
              <a
                aria-label={`${definition.label} for ${label} som PDF`}
                className="ds-button"
                data-variant="secondary"
                href={`/api/reports/${type}/${course.id}?format=pdf`}
              >
                PDF
              </a>
            </span>
          </li>
        );
      })}
      <li className={styles.reportTypeRow}>
        <span className={styles.reportTypeLabel}>
          NIF-årsrapport
          <small className={styles.reportTypeHint}>
            {nifIds.length
              ? `NIF-ID ${nifIds.join(" / ")}`
              : "Fyll inn kurs-ID i Excel"}
          </small>
        </span>
        <span className={styles.formatLinks}>
          <a
            aria-label={`Last ned NIF-rapport for ${label} som Excel`}
            className="ds-button"
            data-variant="secondary"
            href={`/admin/reports/nif/${course.id}`}
          >
            Excel
          </a>
        </span>
      </li>
    </ul>
  );
}
