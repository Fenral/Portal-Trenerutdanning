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
  MobileCourseSwitcher,
  HelpIcon,
  MobileTabBar,
  splitMobileNavigation,
  type MobileNavItem,
} from "./MobileNav";
import { StudentPageTip } from "@/components/guide/PageTip";
import { PortalGuide } from "@/components/guide/PortalGuide";
import styles from "./StudentShell.module.css";
import type { StudentCourseRef } from "@/features/content/student-data";
import {
  COURSE_SCOPE_PARAM,
  MY_COURSES_PATH,
  resolveActiveCourse,
  withCourseScope,
} from "@/features/courses/my-courses";
import { signOutAction } from "@/features/access/sign-out";
import { HELP_PATH } from "@/features/guide/steps";
import { BRAND_WORDMARK } from "@/lib/brand";
import { countLabel } from "@/lib/plural";

type IconName =
  | "home"
  | "courses"
  | "track"
  | "plan"
  | "learning"
  | "sessions"
  | "practice"
  | "submissions"
  | "messages"
  | "board"
  | "certificates"
  | "help";

/** Sidene som viser ett kurs via ?kurs=; der bytter velgeren kurs på stedet. */
const COURSE_SCOPED_SECTIONS = [
  "/student/studieplan",
  "/student/studielop",
  "/student/sessions",
  "/student/practice",
  "/student/assignments",
  "/student/tavle",
] as const;

/**
 * Hvor kursbytteren i sidefeltet sender studenten: samme del av portalen,
 * men for det andre kurset. Fra sider uten kurskontekst går den til kursets
 * læringsløp.
 */
export function switchCourseHref(pathname: string, courseRunId: string) {
  // Hjem viser valgt kurs; byttet skal bli stående på Hjem.
  if (pathname === "/student") return withCourseScope("/student", courseRunId);
  const section = COURSE_SCOPED_SECTIONS.find(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  );
  return section
    ? withCourseScope(section, courseRunId)
    : `${MY_COURSES_PATH}/${courseRunId}`;
}

/** Fanene på mobil, i denne rekkefølgen; resten ligger under «Mer». */
const MOBILE_PRIMARY = ["Hjem", "Pensum", "Praksis", "Eksamen"];

type NavigationItem = Readonly<{
  label: string;
  icon: IconName;
  /** Påkrevd: et nav-punkt uten mål ble tidligere vist som «Senere»,
   *  altså en lovnad i menyen. Typen hindrer at mønsteret kommer tilbake. */
  href: string;
  badge?: number;
  /** Overstyrer «stien starter med href» der to punkter deler prefiks. */
  isCurrent?: (pathname: string) => boolean;
  /** Brødsmulen når punktet er aktivt; ellers brukes etiketten. */
  crumb?: string;
}>;

function Icon({ name }: { name: IconName }) {
  if (name === "certificates") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M7 4h10v8a5 5 0 0 1-10 0V4Z" />
        <path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4M12 17v3M8.5 20h7" />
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

  if (name === "courses") {
    // Stablede lag: flere kurs på samme konto.
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 3.5 3.5 7.75 12 12l8.5-4.25L12 3.5Z" />
        <path d="m3.5 12 8.5 4.25L20.5 12M3.5 16.25 12 20.5l8.5-4.25" />
      </svg>
    );
  }

  if (name === "plan") {
    // Sjekkliste: kravene for å bli godkjent.
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <rect height="17" rx="1.5" width="14" x="5" y="4.5" />
        <path d="M9 3v3h6V3M8.5 11.5l1.5 1.5 2.5-2.5M8.5 17l1.5 1.5 2.5-2.5M14.5 12h1.5M14.5 17.5h1.5" />
      </svg>
    );
  }

  if (name === "track") {
    // Tidslinje: en akse med milepæler.
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M3 12h18" />
        <circle cx="7.5" cy="12" r="2.25" />
        <circle cx="16.5" cy="12" r="2.25" />
        <path d="M7.5 14.25v3M16.5 6.75v-3" />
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

  if (name === "submissions") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M6 3.5h8l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
        <path d="M14 3.5V8h4M8 12h7M8 16h5" />
      </svg>
    );
  }

  if (name === "board") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 16.5V21M8.5 3h7l-1 6 3.5 3.5h-12L9.5 9z" />
      </svg>
    );
  }

  if (name === "messages") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <rect height="13" rx="1.5" width="16" x="4" y="5.5" />
        <path d="m4.5 7 7.5 5.5L19.5 7" />
      </svg>
    );
  }

  if (name === "help") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <path d="M9.8 9a2.4 2.4 0 1 1 3.6 2.1c-.9.5-1.4 1-1.4 2.1M12 17h.01" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M4 10.5 12 4l8 6.5V20H5a1 1 0 0 1-1-1v-8.5Z" />
      <path d="M9 20v-6h6v6" />
    </svg>
  );
}

function initialsFor(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("nb-NO"))
    .join("");
}

export function StudentShell({
  children,
  courses,
  demoMode = false,
  demoPhase = "during",
  guideAutoStart = true,
  unreadMessages = 0,
  userKey,
  userName,
}: Readonly<{
  children: ReactNode;
  /** Studentens egne kurs, aktivt først. Tom liste = ikke tatt opp ennå. */
  courses: readonly StudentCourseRef[];
  demoMode?: boolean;
  /** Demo: før studiestart eller midt i studiet (se features/demo/phase). */
  demoPhase?: DemoPhase;
  /** Av i automatiske tester; se PortalGuide. */
  guideAutoStart?: boolean;
  unreadMessages?: number;
  /** Stabil id for brukeren (profil-id), brukt av velkomstguiden. */
  userKey?: string;
  userName: string;
}>) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Kurskonteksten leses av SIDEN, ikke gjettes. Uten dette kunne sidefeltet,
  // brukerkortet og topbaren navngi et annet kurs enn innholdet på skjermen —
  // og «Læringsløp» kunne stå med aria-current="page" mens lenka pekte til et
  // annet kull.
  const pathCourseId = pathname.startsWith(`${MY_COURSES_PATH}/`)
    ? (pathname.slice(MY_COURSES_PATH.length + 1).split("/")[0] ?? null)
    : null;
  const scopeId = pathCourseId ?? searchParams.get(COURSE_SCOPE_PARAM);
  // Samme regel som sidene (resolveActiveCourse); sidene uten ?kurs=
  // omdirigeres til URL-en med det løste kurset, så de to aldri spriker.
  const activeCourse = resolveActiveCourse(courses, scopeId);
  // Et fullført kurs møtes av gratulasjonen; en velkomst og sidetips oppå
  // den ville sagt «velkommen» og «gratulerer» samtidig.
  const showGuide = guideAutoStart && demoPhase !== "completed";
  const courseRunId = activeCourse?.id ?? null;
  // Velgeren lister kursene i nivårekkefølge: Trener 1, Trener 2, Trener 3.
  const sortedCourses = courses
    .slice()
    .sort((left, right) => left.title.localeCompare(right.title, "nb-NO"));
  const courseTitle = activeCourse?.title ?? "Ingen aktive kurs";

  const navigation: readonly NavigationItem[] = [
    {
      label: "Hjem",
      icon: "home",
      href: withCourseScope("/student", courseRunId),
      isCurrent: (path) => path === "/student",
    },
    {
      label: "Studieplan",
      icon: "plan",
      href: withCourseScope("/student/studieplan", courseRunId),
      // Studieløpet er en fane i Studieplan.
      isCurrent: (path) =>
        path.startsWith("/student/studieplan") ||
        path.startsWith("/student/studielop"),
    },
    {
      label: "Pensum",
      icon: "learning",
      href: courseRunId
        ? `${MY_COURSES_PATH}/${courseRunId}`
        : "/student/content",
      isCurrent: (path) =>
        path.startsWith(`${MY_COURSES_PATH}/`) ||
        path.startsWith("/student/content") ||
        path.startsWith("/student/quiz"),
    },
    {
      label: "Samlinger",
      icon: "sessions",
      href: withCourseScope("/student/sessions", courseRunId),
      isCurrent: (path) => path.startsWith("/student/sessions"),
    },
    {
      label: "Praksis",
      icon: "practice",
      href: withCourseScope("/student/practice", courseRunId),
      isCurrent: (path) => path.startsWith("/student/practice"),
    },
    // Sivert 19.12: «Innleveringer» heter «Eksamen» på Trener 2 og 3.
    // Trener 1 har ingen eksamen, så punktet vises ikke der.
    ...(activeCourse?.level === 1
      ? []
      : [
          {
            label: "Eksamen",
            icon: "submissions",
            href: withCourseScope("/student/assignments", courseRunId),
            isCurrent: (path: string) =>
              path.startsWith("/student/assignments"),
          } satisfies NavigationItem,
        ]),
    {
      label: "Tavle",
      icon: "board",
      href: withCourseScope("/student/tavle", courseRunId),
      isCurrent: (path) => path.startsWith("/student/tavle"),
    },
    {
      label: "Meldinger",
      icon: "messages",
      href: "/student/messages",
      badge: unreadMessages,
    },
    {
      label: "Mine diplomer",
      icon: "certificates",
      href: "/student/certificates",
    },
  ];

  // Ett oppslag brukes både til aktivt menypunkt og til brødsmula, slik at de
  // to aldri kan si forskjellige ting om hvor brukeren er.
  const currentItem = navigation.find((item) =>
    item.isCurrent ? item.isCurrent(pathname) : pathname.startsWith(item.href),
  );
  const breadcrumb = currentItem
    ? (currentItem.crumb ?? currentItem.label)
    : pathname === MY_COURSES_PATH
      ? "Mine kurs"
      : pathname === HELP_PATH.student
        ? "Hjelp"
        : "Min læring";

  const mobileNavigation = splitMobileNavigation(
    navigation.map((item): MobileNavItem => ({
      key: item.label,
      label: item.label,
      href: item.href,
      icon: <Icon name={item.icon} />,
      current: currentItem?.label === item.label,
      badge: item.badge ? countLabel(item.badge, "ulest", "uleste") : undefined,
      guide: item.label,
    })),
    MOBILE_PRIMARY,
    (item) => item.key,
  );
  const hasCourseSwitch = Boolean(activeCourse && courses.length > 1);

  return (
    <div className={styles.frame}>
      <aside className={styles.sidebar}>
        <Link
          className={styles.brand}
          href={withCourseScope("/student", courseRunId)}
        >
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
          <DemoRoleSwitcher currentRole="student" phase={demoPhase} />
        ) : null}

        {/* Kursvalget ligger øverst i menyen (Sivert 18.12.2026): Trener 1,
            2 og 3 står synlig som egne valg, uten en egen «Mine kurs»-side
            imellom. Hjem og resten av menyen gjelder kurset som er valgt. */}
        {activeCourse && courses.length > 1 ? (
          <nav
            aria-label="Kursvalg"
            className={styles.courseChooser}
            data-guide="kursvalg"
          >
            <small>Kurs</small>
            <ul>
              {sortedCourses.map((course) => {
                const isActive = course.id === activeCourse.id;
                return (
                  <li key={course.id}>
                    <Link
                      aria-current={isActive ? "true" : undefined}
                      data-active={isActive || undefined}
                      href={switchCourseHref(pathname, course.id)}
                    >
                      {course.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : activeCourse ? (
          <div className={styles.activeCourse}>
            <small>Aktivt kurs</small>
            <strong>{activeCourse.title}</strong>
          </div>
        ) : null}

        <nav aria-label="Hovedmeny" className={styles.navigation}>
          <ul>
            {navigation.map((item) => {
              const isCurrent = currentItem?.label === item.label;

              return (
                <li key={item.label}>
                  <Link
                    aria-current={isCurrent ? "page" : undefined}
                    className={styles.navigationItem}
                    data-active={isCurrent || undefined}
                    data-guide={item.label}
                    href={item.href}
                  >
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                    {item.badge ? (
                      <span className={styles.navBadge}>
                        {countLabel(item.badge, "ulest", "uleste")}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <Link
          aria-current={pathname === HELP_PATH.student ? "page" : undefined}
          className={`${styles.navigationItem} ${styles.helpLink}`}
          data-active={pathname === HELP_PATH.student || undefined}
          href={HELP_PATH.student}
        >
          <HelpIcon />
          <span>Hjelp og ordliste</span>
        </Link>

        <div className={styles.profile}>
          <span aria-hidden="true" className={styles.avatar}>
            {initialsFor(userName)}
          </span>
          <span>
            <strong>{userName}</strong>
            <small>{courseTitle}</small>
          </span>
        </div>
      </aside>

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <MobileBrand href={withCourseScope("/student", courseRunId)} />
          <MobileContext
            subtitle={hasCourseSwitch ? null : activeCourse?.title}
            title={breadcrumb}
          />
          {hasCourseSwitch && activeCourse ? (
            <MobileCourseSwitcher
              courses={sortedCourses.map((course) => ({
                id: course.id,
                title: course.title,
                href: switchCourseHref(pathname, course.id),
                active: course.id === activeCourse.id,
              }))}
            />
          ) : null}
          <div className={styles.context}>
            <span>Trenerutdanning</span>
            <span aria-hidden="true">/</span>
            <strong>{breadcrumb}</strong>
            {demoMode ? (
              <span className={styles.demoBadge}>DEMO · fiktive data</span>
            ) : null}
          </div>
          {activeCourse ? (
            <div className={styles.courseContext}>
              <Icon name="learning" />
              <span>{activeCourse.title}</span>
            </div>
          ) : null}
          <PortalGuide
            autoStart={showGuide}
            role="student"
            userKey={userKey ?? userName}
          />
          <form action={signOutAction} className={styles.signOut}>
            <button type="submit">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M14 4.5H6.5v15H14M10.5 12h9M16.5 8.5 20 12l-3.5 3.5" />
              </svg>
              <span>Logg ut</span>
            </button>
          </form>
        </header>
        <div className={styles.content}>
          <StudentPageTip
            enabled={showGuide}
            pathname={pathname}
            userKey={userKey ?? userName}
          />
          {children}
        </div>
      </div>

      <MobileTabBar
        helpHref={HELP_PATH.student}
        demoPhase={demoPhase}
        demoRole={demoMode ? "student" : undefined}
        more={mobileNavigation.more}
        primary={mobileNavigation.primary}
        roleLabel={courseTitle}
        userName={userName}
      />
    </div>
  );
}
