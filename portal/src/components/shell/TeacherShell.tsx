"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import type { DemoPhase } from "@/features/demo/phase";

import { DemoRoleSwitcher } from "./DemoRoleSwitcher";
import {
  MobileBrand,
  MobileContext,
  HelpIcon,
  MobileCourseSwitcher,
  MobileTabBar,
  SwitchRoleIcon,
  splitMobileNavigation,
  type MobileNavItem,
} from "./MobileNav";
import { PortalGuide } from "@/components/guide/PortalGuide";
import styles from "./StudentShell.module.css";
import { signOutAction } from "@/features/access/sign-out";
import { HELP_PATH } from "@/features/guide/steps";
import {
  COURSE_SCOPE_PARAM,
  resolveTeacherRunId,
  switchTeacherCourseHref,
  withTeacherScope,
} from "@/features/access/teacher-scope";
import { BRAND_WORDMARK } from "@/lib/brand";

type IconName =
  | "home"
  | "plan"
  | "track"
  | "learning"
  | "sessions"
  | "practice"
  | "people"
  | "attendance"
  | "submissions"
  | "inbox";

type NavigationItem = Readonly<{
  label: string;
  icon: IconName;
  /** Påkrevd: et nav-punkt uten mål ble tidligere vist som «Senere»,
   *  altså en lovnad i menyen. Typen hindrer at mønsteret kommer tilbake. */
  href: string;
  isCurrent?: (pathname: string) => boolean;
}>;

/** Fanene på mobil, i denne rekkefølgen; resten ligger under «Mer».
 *  Som studentens, men Samlinger i stedet for Pensum: oppmøtet føres der,
 *  ofte fra telefonen på selve samlingen. */
const MOBILE_PRIMARY = ["Hjem", "Samlinger", "Praksis", "Eksamen"];

/** Flere kurs enn dette står ikke som liste i sidefeltet, men bak «Bytt kurs». */
const SIDEBAR_COURSE_LIST_MAX = 4;

export type TeacherCourseRef = Readonly<{
  id: string;
  title: string;
  /** Trener 1–3; Trener 1 har ingen eksamen, som hos studenten. */
  level?: number | null;
}>;

function isNavigationItemCurrent(item: NavigationItem, pathname: string) {
  return (
    item.isCurrent?.(pathname) ?? pathname.startsWith(item.href.split("?")[0])
  );
}

function Icon({ name }: Readonly<{ name: IconName }>) {
  if (name === "home") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M4 10.5 12 4l8 6.5V20H5a1 1 0 0 1-1-1v-8.5Z" />
        <path d="M9 20v-6h6v6" />
      </svg>
    );
  }

  if (name === "track") {
    // Tidslinje: en akse med milepæler, som i deltakerens meny.
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M3 12h18" />
        <circle cx="7.5" cy="12" r="2.25" />
        <circle cx="16.5" cy="12" r="2.25" />
        <path d="M7.5 14.25v3M16.5 6.75v-3" />
      </svg>
    );
  }

  if (name === "plan") {
    // Sjekkliste: kravene for å bli godkjent (samme som studentens).
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <rect height="17" rx="1.5" width="14" x="5" y="4.5" />
        <path d="M9 3v3h6V3M8.5 11.5l1.5 1.5 2.5-2.5M8.5 17l1.5 1.5 2.5-2.5M14.5 12h1.5M14.5 17.5h1.5" />
      </svg>
    );
  }

  if (name === "learning") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M4 5.5A3.5 3.5 0 0 1 7.5 4H12v16H7.5A3.5 3.5 0 0 0 4 21.5v-16ZM20 5.5A3.5 3.5 0 0 0 16.5 4H12v16h4.5a3.5 3.5 0 0 1 3.5 1.5v-16Z" />
      </svg>
    );
  }

  if (name === "sessions") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <rect height="15" rx="1.5" width="16" x="4" y="5.5" />
        <path d="M4 10.5h16M8.5 3v2.5M15.5 3v2.5" />
      </svg>
    );
  }

  if (name === "practice") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="8" cy="8" r="2.5" />
        <circle cx="16" cy="8" r="2.5" />
        <path d="M3.5 20v-2a4.5 4.5 0 0 1 9 0v2M11.5 20v-2a4.5 4.5 0 0 1 9 0v2" />
      </svg>
    );
  }

  if (name === "people") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="12" cy="7.5" r="3" />
        <path d="M5.5 20.5v-1.75a6.5 6.5 0 0 1 13 0v1.75" />
      </svg>
    );
  }

  if (name === "attendance") {
    // Kalender med hake: oppmøteføring per samling.
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <rect height="15" rx="1.5" width="16" x="4" y="5.5" />
        <path d="M4 10.5h16M8.5 3v2.5M15.5 3v2.5" />
        <path d="m8.75 14.5 2.25 2.25 4.25-4.25" />
      </svg>
    );
  }

  if (name === "inbox") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <rect height="13" rx="1.5" width="16" x="4" y="5.5" />
        <path d="m4.5 7 7.5 5.5L19.5 7" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M6 3.5h8l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
      <path d="M14 3.5V8h4M8 12h7M8 16h5" />
    </svg>
  );
}

function initialsFor(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toLocaleUpperCase("nb-NO"))
    .join("");
}

export function TeacherShell({
  alsoAdministrator = false,
  children,
  courses,
  defaultCourseId = null,
  demoMode = false,
  demoPhase = "during",
  guideAutoStart = true,
  userKey,
  userName,
}: Readonly<{
  children: ReactNode;
  /** Samme person er også administrator: viser bytte til administrasjonen. */
  alsoAdministrator?: boolean;
  /** Kursgjennomføringene læreren har rolle på, nyeste kull først. */
  courses: readonly TeacherCourseRef[];
  /** Kurset uten ?kurs= (nærmeste samling); samme regel som sidene. */
  defaultCourseId?: string | null;
  demoMode?: boolean;
  /** Demo: før studiestart eller midt i studiet (se features/demo/phase). */
  demoPhase?: DemoPhase;
  /** Av i automatiske tester; se PortalGuide. */
  guideAutoStart?: boolean;
  /** Stabil id for brukeren (profil-id), brukt av velkomstguiden. */
  userKey?: string;
  userName: string;
}>) {
  const switchRole = alsoAdministrator
    ? { href: "/admin", label: "Som administrator" }
    : undefined;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Kurset leses fra URL-en, slik sidene gjør (requireTeacherCourseScope).
  // Uten ?kurs= bruker begge standardkurset, så de to aldri spriker.
  const activeId = resolveTeacherRunId(
    courses,
    searchParams.get(COURSE_SCOPE_PARAM),
    defaultCourseId ?? courses[0]?.id ?? null,
  );
  const activeCourse = courses.find((course) => course.id === activeId) ?? null;
  const courseTitle = activeCourse?.title ?? "Ingen kurs";
  const scoped = (href: string) => withTeacherScope(href, activeCourse?.id);
  const hasCourseSwitch = Boolean(activeCourse && courses.length > 1);

  // Samme punkter i samme rekkefølge som studentens meny (StudentShell),
  // men innholdet er oversikt og føring: hva som venter, oppmøte, godkjent.
  // Deltakere står der studenten har «Mine diplomer»: det er kurslærerens
  // vei til hver enkelt deltaker.
  const navigation: readonly NavigationItem[] = [
    {
      label: "Hjem",
      icon: "home",
      href: scoped("/teacher"),
      // Tavla står på Hjem (Sivert 21.12), ikke som eget menypunkt.
      isCurrent: (path) =>
        path === "/teacher" || path.startsWith("/teacher/tavle"),
    },
    {
      label: "Læringsløp",
      icon: "plan",
      href: scoped("/teacher/studieplan"),
    },
    // Samme linje som deltakeren ser, for hele kullet.
    {
      label: "Tidslinje",
      icon: "track",
      href: scoped("/teacher/studielop"),
    },
    {
      label: "Pensum",
      icon: "learning",
      href: scoped("/teacher/course"),
      // «/teacher/courses» starter også med «/teacher/course».
      isCurrent: (path) =>
        path === "/teacher/course" || path.startsWith("/teacher/course/"),
    },
    {
      label: "Samlinger",
      icon: "sessions",
      href: scoped("/teacher/sessions"),
      // Oppmøteføringen er en fane under Samlinger, som hos studenten.
      isCurrent: (path) =>
        path.startsWith("/teacher/sessions") ||
        path.startsWith("/teacher/attendance"),
    },
    { label: "Praksis", icon: "practice", href: scoped("/teacher/practice") },
    // Trener 1 har ingen eksamen, så punktet vises ikke der (som hos studenten).
    ...(activeCourse?.level === 1
      ? []
      : [
          {
            label: "Eksamen",
            icon: "submissions",
            href: scoped("/teacher/eksamen"),
            isCurrent: (path: string) =>
              path.startsWith("/teacher/eksamen") ||
              path.startsWith("/teacher/assignments"),
          } satisfies NavigationItem,
        ]),
    { label: "Meldinger", icon: "inbox", href: scoped("/teacher/inbox") },
    {
      label: "Deltakere",
      icon: "people",
      href: scoped("/teacher/participants"),
    },
  ];
  const currentItem = navigation.find((item) =>
    isNavigationItemCurrent(item, pathname),
  );
  const sectionLabel =
    currentItem?.label ??
    (pathname === HELP_PATH.teacher ? "Hjelp" : undefined);
  const mobileNavigation = splitMobileNavigation(
    navigation.map((item): MobileNavItem => ({
      key: item.label,
      label: item.label,
      href: item.href,
      icon: <Icon name={item.icon} />,
      current: item === currentItem,
      guide: item.label,
    })),
    MOBILE_PRIMARY,
    (item) => item.key,
  );

  return (
    <div className={styles.frame}>
      <aside className={styles.sidebar}>
        <Link className={styles.brand} href={scoped("/teacher")}>
          <Image
            alt=""
            aria-hidden="true"
            className={styles.brandMark}
            height={36}
            priority
            src="/ngf-skjold.png"
            width={36}
          />
          <span>{BRAND_WORDMARK}</span>
        </Link>

        {demoMode ? (
          <DemoRoleSwitcher
            currentLevel={activeCourse?.level ?? null}
            currentRole="teacher"
            phase={demoPhase}
          />
        ) : null}

        {/* Samme kursvalg som studenten: kursene står synlige øverst i
            menyen, og alt under gjelder kurset som er valgt. Mange kurs
            (Trener 1 har opptil ti kurssteder) samles bak «Bytt kurs». */}
        {hasCourseSwitch &&
        activeCourse &&
        courses.length <= SIDEBAR_COURSE_LIST_MAX ? (
          <nav
            aria-label="Kursvalg"
            className={styles.courseChooser}
            data-guide="kursvalg"
          >
            <ul>
              {courses.map((course) => {
                const isActive = course.id === activeCourse.id;
                return (
                  <li key={course.id}>
                    <Link
                      aria-current={isActive ? "true" : undefined}
                      data-active={isActive || undefined}
                      href={switchTeacherCourseHref(pathname, course.id)}
                    >
                      {course.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : hasCourseSwitch ? (
          <div className={styles.activeCourse} data-guide="kursvalg">
            <strong>{courseTitle}</strong>
            <Link
              className={styles.activeCourseSwitch}
              href={scoped("/teacher/courses")}
            >
              Bytt kurs
            </Link>
          </div>
        ) : null}

        <nav aria-label="Hovedmeny" className={styles.navigation}>
          <ul>
            {navigation.map((item) => {
              const current = isNavigationItemCurrent(item, pathname);

              return (
                <li key={item.label}>
                  <Link
                    aria-current={current ? "page" : undefined}
                    className={styles.navigationItem}
                    data-active={current || undefined}
                    data-guide={item.label}
                    href={item.href}
                  >
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <Link
          aria-current={pathname === HELP_PATH.teacher ? "page" : undefined}
          className={`${styles.navigationItem} ${styles.helpLink}`}
          data-active={pathname === HELP_PATH.teacher || undefined}
          href={HELP_PATH.teacher}
        >
          <HelpIcon />
          <span>Hjelp</span>
        </Link>
        {switchRole ? (
          <Link className={styles.navigationItem} href={switchRole.href}>
            <SwitchRoleIcon />
            <span>{switchRole.label}</span>
          </Link>
        ) : null}

        <div className={styles.profile}>
          <span aria-hidden="true" className={styles.avatar}>
            {initialsFor(userName)}
          </span>
          <span>
            <strong>{userName}</strong>
            <small>Kurslærer</small>
          </span>
        </div>
      </aside>

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <MobileBrand href={scoped("/teacher")} />
          <MobileContext
            subtitle={hasCourseSwitch ? null : courseTitle}
            title={sectionLabel ?? "Kurslærer"}
          />
          {hasCourseSwitch && activeCourse ? (
            <MobileCourseSwitcher
              courses={courses.map((course) => ({
                id: course.id,
                title: course.title,
                href: switchTeacherCourseHref(pathname, course.id),
                active: course.id === activeCourse.id,
              }))}
            />
          ) : null}
          <div className={styles.context}>
            <strong>{courseTitle}</strong>
            {demoMode ? <span className={styles.demoBadge}>DEMO</span> : null}
          </div>

          <PortalGuide
            autoStart={guideAutoStart}
            role="teacher"
            userKey={userKey ?? userName}
          />
          <form action={signOutAction} className={styles.signOut}>
            <button title="Logg ut" type="submit">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M14 4.5H6.5v15H14M10.5 12h9M16.5 8.5 20 12l-3.5 3.5" />
              </svg>
              <span>Logg ut</span>
            </button>
          </form>
        </header>
        <div className={styles.content}>{children}</div>
      </div>

      <MobileTabBar
        helpHref={HELP_PATH.teacher}
        demoLevel={activeCourse?.level ?? null}
        demoPhase={demoPhase}
        demoRole={demoMode ? "teacher" : undefined}
        more={mobileNavigation.more}
        primary={mobileNavigation.primary}
        roleLabel="Kurslærer"
        switchRole={switchRole}
        userName={userName}
      />
    </div>
  );
}
