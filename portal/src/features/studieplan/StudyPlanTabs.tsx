import Link from "next/link";

import { withCourseScope } from "@/features/courses/my-courses";

import styles from "./StudyPlanTabs.module.css";

/**
 * Studieplan og Studieløpet er to visninger av samme kurs: hva som kreves,
 * og når det skjer. De ligger som faner på ett menypunkt i stedet for to
 * menypunkter som overlapper.
 */
export function StudyPlanTabs({
  active,
  courseRunId,
}: Readonly<{ active: "plan" | "track"; courseRunId: string }>) {
  const tabs = [
    {
      id: "plan",
      label: "Krav for godkjenning",
      href: withCourseScope("/student/studieplan", courseRunId),
    },
    {
      id: "track",
      label: "Hele løpet",
      href: withCourseScope("/student/studielop", courseRunId),
    },
  ] as const;

  return (
    <nav aria-label="Studieplan" className={styles.tabs}>
      {tabs.map((tab) => (
        <Link
          aria-current={tab.id === active ? "page" : undefined}
          href={tab.href}
          key={tab.id}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
