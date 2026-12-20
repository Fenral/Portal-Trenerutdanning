"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { DemoRoleSwitcher } from "./DemoRoleSwitcher";
import {
  MobileBrand,
  MobileContext,
  HelpIcon,
  MobileTabBar,
  splitMobileNavigation,
  type MobileNavItem,
} from "./MobileNav";
import { PortalGuide } from "@/components/guide/PortalGuide";
import styles from "./AdminShell.module.css";
import { signOutAction } from "@/features/access/sign-out";
import { HELP_PATH } from "@/features/guide/steps";
import { BRAND_WORDMARK } from "@/lib/brand";

type IconName =
  | "access"
  | "chart"
  | "content"
  | "courses"
  | "duplicates"
  | "import"
  | "insights"
  | "map"
  | "people"
  | "reports"
  | "settings";

type NavigationItem = Readonly<{
  label: string;
  icon: IconName;
  /** Påkrevd: et nav-punkt uten mål ble tidligere vist som «Senere»,
   *  altså en lovnad i menyen. Typen hindrer at mønsteret kommer tilbake. */
  href: string;
}>;

const navigationItems: readonly NavigationItem[] = [
  { label: "Oversikt", icon: "chart", href: "/admin" },
  { label: "Kurs", icon: "courses", href: "/admin/courses" },
  { label: "Kurssteder", icon: "map", href: "/admin/kurssteder" },
  { label: "Deltakere", icon: "people", href: "/admin/deltakere" },
  { label: "Brukere", icon: "people", href: "/admin/brukere" },
  { label: "Tilganger", icon: "access", href: "/admin/access" },
  { label: "Import", icon: "import", href: "/admin/import" },
  { label: "Innhold", icon: "content", href: "/editor/content" },
  { label: "Rapporter", icon: "reports", href: "/admin/reports" },
  { label: "Innsikt", icon: "insights", href: "/admin/insights/ai-query" },
];

/** Fanene på mobil (etter adresse), i denne rekkefølgen; resten ligger
 *  under «Mer». */
const MOBILE_PRIMARY_HREFS = [
  "/admin",
  "/admin/courses",
  "/admin/brukere",
  "/admin/reports",
];

/** «Oversikt» (/admin) er prefiks for alle admin-sider og markeres derfor
 *  kun på eksakt treff. */
function isNavigationItemCurrent(item: NavigationItem, pathname: string) {
  if (item.href === "/admin") return pathname === "/admin";
  return (
    pathname.startsWith(item.href) ||
    // Duplikatsiden hører til under Deltakere.
    (item.href === "/admin/deltakere" && pathname.startsWith("/admin/people"))
  );
}

function NavigationIcon({ name }: { name: IconName }) {
  if (name === "access") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="8" cy="8" r="4.5" />
        <path d="M8 12.5V20M8 16h4M14.5 5.5 20 11M17.5 8l2-2" />
      </svg>
    );
  }

  if (name === "map") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
    );
  }

  if (name === "courses") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M7 3v3M17 3v3M4.5 9h15M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
      </svg>
    );
  }

  if (name === "people") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 20v-2.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V20M15 5.5a3 3 0 0 1 0 5.5M17 13.5a4.5 4.5 0 0 1 3.5 4.4V20" />
      </svg>
    );
  }

  if (name === "duplicates") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="8" cy="9" r="2.5" />
        <circle cx="16" cy="9" r="2.5" />
        <path d="M3.5 19v-1.5A3.5 3.5 0 0 1 7 14h2a3.5 3.5 0 0 1 3 1.7A3.5 3.5 0 0 1 15 14h2a3.5 3.5 0 0 1 3.5 3.5V19" />
      </svg>
    );
  }

  if (name === "import") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4.5 15v4a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4" />
      </svg>
    );
  }

  if (name === "content") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M6 3.5h8l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
        <path d="M14 3.5V8h4M8 12h7M8 16h7" />
      </svg>
    );
  }

  if (name === "insights") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="10.5" cy="10.5" r="6" />
        <path d="M15 15l5 5M10.5 7.5v6M7.5 10.5h6" />
      </svg>
    );
  }

  if (name === "reports") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M5 20V10M12 20V4M19 20v-7M3 20.5h18" />
      </svg>
    );
  }

  if (name === "settings") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="3" />
        <path d="M19 13.5v-3l-2-.7a7 7 0 0 0-.7-1.7l.9-1.9-2.1-2.1-1.9.9a7 7 0 0 0-1.7-.7l-.7-2h-3l-.7 2a7 7 0 0 0-1.7.7l-1.9-.9-2.1 2.1.9 1.9a7 7 0 0 0-.7 1.7l-2 .7v3l2 .7a7 7 0 0 0 .7 1.7l-.9 1.9 2.1 2.1 1.9-.9a7 7 0 0 0 1.7.7l.7 2h3l.7-2a7 7 0 0 0 1.7-.7l1.9.9 2.1-2.1-.9-1.9a7 7 0 0 0 .7-1.7l2-.7Z" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M4 19.5V11l8-6 8 6v8.5a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5Z" />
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

export function AdminShell({
  children,
  demoMode = false,
  guideAutoStart = true,
  userKey,
  userName,
  roleLabel = "Administrator",
  contextLabel = "Administrasjon",
  // Ingen standard: «Kursår 2026» stemte ikke med kurset som ble opprettet
  // (startår 2027) og sa ingenting om hvor man var.
  topbarLabel,
}: {
  children: ReactNode;
  demoMode?: boolean;
  /** Av i automatiske tester; se PortalGuide. */
  guideAutoStart?: boolean;
  /** Stabil id for brukeren. Uten den vises ingen velkomstguide. */
  userKey?: string;
  userName: string;
  roleLabel?: "Administrator" | "Redaktør";
  contextLabel?: string;
  topbarLabel?: string;
}) {
  const pathname = usePathname();
  // Redaktøren har ikke tilgang til administrasjonssidene. Tidligere ble de
  // vist som døde punkter merket «Senere» — en meny som lover noe den ikke
  // holder. Nå utelates de: menyen viser det du faktisk kan gå til.
  const editorHiddenLabels = new Set([
    "Oversikt",
    "Kurs",
    "Deltakere",
    "Rapporter",
    "Innsikt",
    // /admin/access og /admin/import avviser redaktøren med notFound; å vise
    // punktene ville vært nye blindveier av samme slag som «Senere».
    "Tilganger",
    "Import",
  ]);
  const availableNavigationItems =
    roleLabel === "Redaktør"
      ? navigationItems.filter((item) => !editorHiddenLabels.has(item.label))
      : navigationItems;
  const currentItem = availableNavigationItems.find((item) =>
    isNavigationItemCurrent(item, pathname),
  );
  // Brødsmula viser seksjonen brukeren står i, ikke bare «Administrasjon».
  const currentLabel =
    currentItem?.label ?? (pathname === HELP_PATH.admin ? "Hjelp" : undefined);
  const sectionLabel = currentLabel === contextLabel ? undefined : currentLabel;
  const mobileNavigation = splitMobileNavigation(
    availableNavigationItems.map((item): MobileNavItem => ({
      key: item.href,
      label: item.label,
      href: item.href,
      icon: <NavigationIcon name={item.icon} />,
      current: item === currentItem,
      guide: item.label,
    })),
    MOBILE_PRIMARY_HREFS,
    (item) => item.key,
  );

  return (
    <div className={styles.frame}>
      <aside aria-label="Sidemeny" className={styles.sidebar}>
        <Link className={styles.brand} href="/admin/courses">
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

        {demoMode ? <DemoRoleSwitcher currentRole="admin" /> : null}

        <div className={styles.navigationBlock}>
          <p className={styles.navigationLabel}>Administrasjon</p>
          <nav aria-label="Hovedmeny">
            <ul>
              {availableNavigationItems.map((item) => {
                const isCurrent = isNavigationItemCurrent(item, pathname);

                return (
                  <li key={item.label}>
                    <Link
                      aria-current={isCurrent ? "page" : undefined}
                      className={styles.navigationItem}
                      data-active={isCurrent || undefined}
                      data-guide={item.label}
                      href={item.href}
                    >
                      <NavigationIcon name={item.icon} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {roleLabel === "Administrator" ? (
          <Link
            aria-current={pathname === HELP_PATH.admin ? "page" : undefined}
            className={`${styles.navigationItem} ${styles.helpLink}`}
            data-active={pathname === HELP_PATH.admin || undefined}
            href={HELP_PATH.admin}
          >
            <HelpIcon />
            <span>Hjelp og ordliste</span>
          </Link>
        ) : null}

        <div className={styles.profile}>
          <span aria-hidden="true" className={styles.avatar}>
            {initialsFor(userName)}
          </span>
          <span>
            <strong>{userName}</strong>
            <small>{roleLabel}</small>
          </span>
        </div>
      </aside>

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <MobileBrand href="/admin/courses" />
          <MobileContext
            subtitle={sectionLabel ? contextLabel : null}
            title={sectionLabel ?? contextLabel}
          />
          <div className={styles.context}>
            <span>Trenerutdanning</span>
            <span aria-hidden="true">/</span>
            {sectionLabel ? (
              <>
                <span>{contextLabel}</span>
                <span aria-hidden="true">/</span>
                <strong>{sectionLabel}</strong>
              </>
            ) : (
              <strong>{contextLabel}</strong>
            )}
            {demoMode ? (
              <span className={styles.demoBadge}>DEMO · fiktive data</span>
            ) : null}
          </div>
          <div className={styles.topbarMeta}>
            {topbarLabel ? (
              <span>
                <NavigationIcon name="courses" />
                {topbarLabel}
              </span>
            ) : null}
            <span aria-hidden="true" className={styles.userIcon}>
              {initialsFor(userName)}
            </span>
          </div>
          {/* Redaktørens meny mangler punktene rundturen viser. */}
          {userKey && roleLabel === "Administrator" ? (
            <PortalGuide
              autoStart={guideAutoStart}
              role="admin"
              userKey={userKey}
            />
          ) : null}
          <form action={signOutAction} className={styles.signOut}>
            <button type="submit">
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
        helpHref={roleLabel === "Administrator" ? HELP_PATH.admin : undefined}
        demoRole={demoMode ? "admin" : undefined}
        more={mobileNavigation.more}
        primary={mobileNavigation.primary}
        roleLabel={roleLabel}
        userName={userName}
      />
    </div>
  );
}
