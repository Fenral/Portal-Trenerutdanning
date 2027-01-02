"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { DemoPhase } from "@/features/demo/phase";

import { DemoRoleSwitcher, type DemoRole } from "./DemoRoleSwitcher";
import styles from "./MobileNav.module.css";
import { signOutAction } from "@/features/access/sign-out";

/**
 * Mobilnavigasjonen for alle tre skallene (≤ 48 rem, og telefonen på
 * tvers): et lavt toppfelt og en
 * fast fanelinje nederst med fire hovedpunkter og «Mer». Menypunktene er de
 * samme som i sidefeltet — skallene sender inn sin egen liste, så det finnes
 * én definisjon per rolle. På skrivebord er alt her skjult.
 */

export type MobileNavItem = Readonly<{
  /** Stabil nøkkel; samme som etiketten i sidefeltet. */
  key: string;
  label: string;
  href: string;
  icon: ReactNode;
  current: boolean;
  /** Ferdig formulert, f.eks. «2 uleste». */
  badge?: string;
  /** Mål for velkomstguiden (data-guide). Samme verdi som i sidefeltet. */
  guide?: string;
}>;

/** Hvor mange faner som står fast i linjen før «Mer». */
const PRIMARY_TAB_COUNT = 4;

/**
 * Deler menyen i faner og «Mer». `isPrimary` gir rekkefølgen for fanene;
 * mangler noen av dem fylles
 * linjen opp med de neste punktene i menyens egen rekkefølge.
 */
export function splitMobileNavigation<T>(
  items: readonly T[],
  primaryKeys: readonly string[],
  keyOf: (item: T) => string,
): { primary: T[]; more: T[] } {
  const primary = primaryKeys
    .map((key) => items.find((item) => keyOf(item) === key))
    .filter((item): item is T => item !== undefined)
    .slice(0, PRIMARY_TAB_COUNT);
  for (const item of items) {
    if (primary.length >= PRIMARY_TAB_COUNT) break;
    if (!primary.includes(item)) primary.push(item);
  }
  return {
    primary,
    more: items.filter((item) => !primary.includes(item)),
  };
}

/**
 * Bunnark på <dialog> med showModal(): fokus holdes i arket, Esc og trykk
 * utenfor lukker, og fokus går tilbake til knappen som åpnet det.
 */
export function MobileSheet({
  children,
  onClose,
  open,
  title,
}: Readonly<{
  children: ReactNode;
  onClose: () => void;
  open: boolean;
  title: string;
}>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const headingId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof dialog.showModal !== "function") return;
    if (open && !dialog.open) {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      returnFocusRef.current?.focus();
    }
  }, [open]);

  return (
    <dialog
      aria-labelledby={headingId}
      className={styles.sheet}
      data-mobile-sheet=""
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Trykk på sløret (selve dialogen, utenfor arket) lukker.
        if (event.target === event.currentTarget) onClose();
      }}
      ref={dialogRef}
    >
      {open ? (
        <div className={styles.sheetPanel}>
          <div className={styles.sheetHeader}>
            <h2 id={headingId}>{title}</h2>
            <button
              aria-label="Lukk"
              className={styles.sheetClose}
              onClick={onClose}
              type="button"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

/** Lukker et ark når brukeren har navigert til en ny side. */
function useCloseOnNavigation(close: () => void) {
  const pathname = usePathname();
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    closeRef.current();
  }, [pathname]);
}

/** NGF-skjoldet i mobilens toppfelt. Lenker til rollens startside. */
export function MobileBrand({ href }: Readonly<{ href: string }>) {
  return (
    <Link aria-label="Til forsiden" className={styles.brand} href={href}>
      <Image
        alt=""
        aria-hidden="true"
        height={32}
        src="/ngf-skjold.png"
        width={32}
      />
    </Link>
  );
}

/** Sidetittel og kontekst i mobilens toppfelt. */
export function MobileContext({
  subtitle,
  title,
}: Readonly<{ subtitle?: string | null; title: string }>) {
  return (
    <div className={styles.context}>
      <strong>{title}</strong>
      {subtitle ? <small>{subtitle}</small> : null}
    </div>
  );
}

export type MobileCourseOption = Readonly<{
  id: string;
  title: string;
  href: string;
  active: boolean;
}>;

/** Kursbytteren i mobilens toppfelt: en knapp som åpner et ark med kursene. */
export function MobileCourseSwitcher({
  courses,
}: Readonly<{ courses: readonly MobileCourseOption[] }>) {
  const [open, setOpen] = useState(false);
  useCloseOnNavigation(() => setOpen(false));
  const active = courses.find((course) => course.active) ?? courses[0];
  if (!active) return null;

  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        className={styles.courseButton}
        data-guide="kursvalg"
        onClick={() => setOpen(true)}
        type="button"
      >
        <span className="nivaa-sr-only">Bytt kurs. Valgt: </span>
        <span className={styles.courseButtonLabel}>{active.title}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="m7 10 5 5 5-5" />
        </svg>
      </button>
      <MobileSheet onClose={() => setOpen(false)} open={open} title="Velg kurs">
        <p className={styles.sheetLead}>
          Resten av menyen gjelder kurset som er valgt.
        </p>
        <ul className={styles.sheetList}>
          {courses.map((course) => (
            <li key={course.id}>
              <Link
                aria-current={course.active ? "true" : undefined}
                className={styles.sheetLink}
                data-active={course.active || undefined}
                href={course.href}
                onClick={() => setOpen(false)}
              >
                <span>{course.title}</span>
                {course.active ? (
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </MobileSheet>
    </>
  );
}

/** Spørsmålstegn i sirkel: hjelp og ordliste. Samme tegn som «Rundtur». */
export function HelpIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.8 9a2.4 2.4 0 1 1 3.6 2.1c-.9.5-1.4 1-1.4 2.1M12 17h.01" />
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

/**
 * Fanelinjen nederst og «Mer»-arket. «Mer» har resten av menyen, kontoen
 * (navn, rolle, Logg ut) og — i demo — bytte av demovisning.
 */
/** To piler: samme person bytter mellom rollene sine. */
export function SwitchRoleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M4 8.5h15M15.5 5 19 8.5 15.5 12M20 15.5H5M8.5 12 5 15.5 8.5 19" />
    </svg>
  );
}

export function MobileTabBar({
  demoLevel,
  demoPhase,
  demoRole,
  helpHref,
  more,
  primary,
  roleLabel,
  switchRole,
  userName,
}: Readonly<{
  /** Demo: nivået på kurset som vises. */
  demoLevel?: number | null;
  /** Demo: før studiestart eller midt i studiet. */
  demoPhase?: DemoPhase;
  /** Satt i demo: viser bytte av demovisning i «Mer». */
  demoRole?: DemoRole;
  /** Hjelp og ordliste for rollen. Står nederst i «Mer»-arket. */
  helpHref?: string;
  more: readonly MobileNavItem[];
  primary: readonly MobileNavItem[];
  roleLabel: string;
  /** Den andre rollen til samme person. Står under Hjelp. */
  switchRole?: Readonly<{ href: string; label: string }>;
  userName: string;
}>) {
  const [open, setOpen] = useState(false);
  useCloseOnNavigation(() => setOpen(false));
  const pathname = usePathname();
  const onHelp = helpHref !== undefined && pathname === helpHref;
  const currentInMore = more.find((item) => item.current);
  const moreHasBadge = more.some((item) => item.badge);

  return (
    <>
      <nav aria-label="Hovedmeny" className={styles.tabBar}>
        <ul>
          {primary.map((item) => (
            <li key={item.key}>
              <Link
                aria-current={item.current ? "page" : undefined}
                className={styles.tab}
                data-active={item.current || undefined}
                data-guide={item.guide}
                href={item.href}
              >
                <span className={styles.tabIcon}>
                  {item.icon}
                  {item.badge ? (
                    <span aria-hidden="true" className={styles.dot} />
                  ) : null}
                </span>
                <span className={styles.tabLabel}>{item.label}</span>
                {item.badge ? (
                  <span className="nivaa-sr-only">, {item.badge}</span>
                ) : null}
              </Link>
            </li>
          ))}
          <li>
            <button
              aria-expanded={open}
              aria-haspopup="dialog"
              className={styles.tab}
              data-active={currentInMore || onHelp ? true : undefined}
              onClick={() => setOpen(true)}
              type="button"
            >
              <span className={styles.tabIcon}>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <circle cx="5.5" cy="12" r="1.25" />
                  <circle cx="12" cy="12" r="1.25" />
                  <circle cx="18.5" cy="12" r="1.25" />
                </svg>
                {moreHasBadge ? (
                  <span aria-hidden="true" className={styles.dot} />
                ) : null}
              </span>
              <span className={styles.tabLabel}>Mer</span>
              {currentInMore || onHelp ? (
                <span className="nivaa-sr-only">
                  , du er på {currentInMore?.label ?? "Hjelp"}
                </span>
              ) : null}
            </button>
          </li>
        </ul>
      </nav>

      <MobileSheet onClose={() => setOpen(false)} open={open} title="Mer">
        {more.length > 0 ? (
          <nav aria-label="Flere sider">
            <ul className={styles.sheetList}>
              {more.map((item) => (
                <li key={item.key}>
                  <Link
                    aria-current={item.current ? "page" : undefined}
                    className={styles.sheetLink}
                    data-active={item.current || undefined}
                    href={item.href}
                    onClick={() => setOpen(false)}
                  >
                    <span className={styles.sheetIcon}>{item.icon}</span>
                    <span>{item.label}</span>
                    {item.badge ? (
                      <span className={styles.sheetBadge}>{item.badge}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {helpHref ? (
          <ul className={`${styles.sheetList} ${styles.helpList}`}>
            <li>
              <Link
                aria-current={onHelp ? "page" : undefined}
                className={styles.sheetLink}
                data-active={onHelp || undefined}
                href={helpHref}
                onClick={() => setOpen(false)}
              >
                <span className={styles.sheetIcon}>
                  <HelpIcon />
                </span>
                <span>Hjelp</span>
              </Link>
            </li>
            {switchRole ? (
              <li>
                <Link className={styles.sheetLink} href={switchRole.href}>
                  <span className={styles.sheetIcon}>
                    <SwitchRoleIcon />
                  </span>
                  <span>{switchRole.label}</span>
                </Link>
              </li>
            ) : null}
          </ul>
        ) : null}

        <div className={styles.account}>
          <span aria-hidden="true" className={styles.avatar}>
            {initialsFor(userName)}
          </span>
          <span className={styles.accountName}>
            <strong>{userName}</strong>
            <small>{roleLabel}</small>
          </span>
          <form action={signOutAction}>
            <button className={styles.signOut} type="submit">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M14 4.5H6.5v15H14M10.5 12h9M16.5 8.5 20 12l-3.5 3.5" />
              </svg>
              Logg ut
            </button>
          </form>
        </div>

        {demoRole ? (
          <div className={styles.demo}>
            <p className={styles.demoNote}>DEMO · fiktive data</p>
            <DemoRoleSwitcher
              currentLevel={demoLevel}
              currentRole={demoRole}
              phase={demoPhase}
            />
          </div>
        ) : null}
      </MobileSheet>
    </>
  );
}
