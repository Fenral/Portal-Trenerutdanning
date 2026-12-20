import Link from "next/link";

import { withTeacherScope } from "@/features/access/teacher-scope";
import styles from "@/features/studieplan/StudyPlanTabs.module.css";

/**
 * Faner under ett menypunkt hos kurslæreren, slik studentens Studieplan har
 * faner. Samlinger og oppmøteføringen er to visninger av samme samlinger.
 */
export function TeacherSessionTabs({
  active,
  courseRunId,
}: Readonly<{
  active: "sessions" | "attendance";
  courseRunId?: string | null;
}>) {
  const scoped = (path: string) => withTeacherScope(path, courseRunId);
  const tabs = [
    { id: "sessions", label: "Samlinger", href: scoped("/teacher/sessions") },
    { id: "attendance", label: "Oppmøte", href: scoped("/teacher/attendance") },
  ] as const;

  return (
    <nav aria-label="Samlinger" className={styles.tabs}>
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
