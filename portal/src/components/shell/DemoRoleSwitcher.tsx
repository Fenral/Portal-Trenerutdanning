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

function loginHref(role: DemoRole, phase: DemoPhase): string {
  return `/test-login?as=${demoLogins[role][phase]}`;
}

export function DemoRoleSwitcher({
  currentRole,
  phase = "during",
}: Readonly<{ currentRole: DemoRole; phase?: DemoPhase }>) {
  return (
    <nav aria-label="Bytt demovisning" className={styles.switcher}>
      <p>Vis demo som</p>
      <div>
        {demoRoles.map((role) => (
          <a
            aria-current={role.id === currentRole ? "page" : undefined}
            data-current={role.id === currentRole || undefined}
            // Rollebytte holder tidspunktet, så «før start» kan vises for
            // både student og kurslærer etter hverandre.
            href={loginHref(role.id, phase)}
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
                href={loginHref(currentRole, option.id)}
                key={option.id}
              >
                {option.label}
              </a>
            ))}
          </div>
        </>
      )}
    </nav>
  );
}
