import { DEMO_PHASES, type DemoPhase } from "@/features/demo/phase";

import styles from "./DemoRoleSwitcher.module.css";

export type DemoRole = "student" | "teacher" | "admin";

/**
 * Demobrukeren bak hver rolle og hvert tidspunkt i studiet (Sivert
 * 20.12.2026: bryter for «før man starter», «midt inne i det» og
 * «fullført»). Admin har bare én visning.
 */
const demoLogins: Readonly<
  Record<DemoRole, Readonly<Record<DemoPhase, string>>>
> = {
  student: {
    before: "student-for",
    during: "student-selma",
    completed: "student-ferdig",
  },
  teacher: {
    before: "teacher-for",
    during: "teacher-t3",
    completed: "teacher-ferdig",
  },
  admin: { before: "admin", during: "admin", completed: "admin" },
};

const demoRoles: ReadonlyArray<Readonly<{ id: DemoRole; label: string }>> = [
  { id: "student", label: "Student" },
  { id: "teacher", label: "Kurslærer" },
  { id: "admin", label: "Admin" },
];

type DemoLevel = 1 | 2 | 3;

const demoLevels: readonly DemoLevel[] = [1, 2, 3];

/**
 * Demobrukerne per nivå midt i studiet (Sivert 21.12: «hvor kan jeg velge
 * Trener 1, 2 og 3?», 22.12: også som student). Henrik (student-t2) går på
 * alle tre nivåene, så «niva» åpner Trener 2-kurset hans.
 */
const levelLogins: Readonly<
  Record<"student" | "teacher", Readonly<Record<DemoLevel, string>>>
> = {
  student: {
    1: "student-marius",
    2: "student-t2&niva=2",
    3: demoLogins.student.during,
  },
  teacher: {
    1: "teacher",
    2: "teacher-t2",
    3: demoLogins.teacher.during,
  },
};

function isDemoLevel(level: number | null): level is DemoLevel {
  return level === 1 || level === 2 || level === 3;
}

/**
 * «Før start» og «Fullført» finnes bare for Trener 3 i demodataene. Trener 1
 * og 2 åpnes derfor alltid midt i studiet.
 */
function loginHref(
  role: DemoRole,
  phase: DemoPhase,
  level: number | null,
): string {
  const alias =
    role !== "admin" &&
    isDemoLevel(level) &&
    (phase === "during" || level !== 3)
      ? levelLogins[role][level]
      : demoLogins[role][phase];
  return `/test-login?as=${alias}`;
}

export function DemoRoleSwitcher({
  currentLevel = null,
  currentRole,
  phase = "during",
}: Readonly<{
  /** Nivået på kurset som vises; markerer valgt nivå. */
  currentLevel?: number | null;
  currentRole: DemoRole;
  phase?: DemoPhase;
}>) {
  return (
    <nav aria-label="Bytt demovisning" className={styles.switcher}>
      <p>Vis demo som</p>
      <div>
        {demoRoles.map((role) => (
          <a
            aria-current={role.id === currentRole ? "page" : undefined}
            data-current={role.id === currentRole || undefined}
            // Rollebytte holder tidspunktet og nivået, så samme visning kan
            // vises for både student og kurslærer etter hverandre.
            href={loginHref(role.id, phase, currentLevel)}
            key={role.id}
          >
            {role.label}
          </a>
        ))}
      </div>
      {currentRole === "admin" ? null : (
        <>
          <p className={styles.phaseLabel}>Studiet</p>
          <div className={styles.phases}>
            {DEMO_PHASES.map((option) => (
              <a
                aria-current={option.id === phase ? "true" : undefined}
                data-current={option.id === phase || undefined}
                href={loginHref(
                  currentRole,
                  option.id,
                  option.id === "during" ? currentLevel : null,
                )}
                key={option.id}
              >
                {option.label}
              </a>
            ))}
          </div>
          <p className={styles.phaseLabel}>Nivå</p>
          <div className={styles.phases}>
            {demoLevels.map((level) => (
              <a
                aria-current={level === currentLevel ? "true" : undefined}
                data-current={level === currentLevel || undefined}
                href={loginHref(currentRole, phase, level)}
                key={level}
              >
                {`Trener ${level}`}
              </a>
            ))}
          </div>
        </>
      )}
    </nav>
  );
}
