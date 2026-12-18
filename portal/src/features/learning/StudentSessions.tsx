import Link from "next/link";

import { Progress } from "@/components/ui/Progress";
import { Status, type StatusTone } from "@/components/ui/Status";
import type { StudentResourceView } from "@/features/content/student-data";

import { ResourceLinkList } from "./StudentResources";
import { Tick } from "./Tick";
import { BackIcon, ChevronIcon } from "./icons";
import type { SessionTimingView } from "./session-pages";

import styles from "./StudentSessions.module.css";

type Tone = Readonly<{ tone: StatusTone; label: string }>;

export type SessionListItem = Readonly<{
  id: string;
  title: string;
  href: string;
  isYouthDrive: boolean;
  scheduleLabel: string;
  locationText: string | null;
  tile: Readonly<{ days: string; month: string }> | null;
  timing: SessionTimingView | null;
  attendance: Tone | null;
  fileCount: number;
  hasPresentation: boolean;
}>;

function fileCount(count: number): string {
  return `${count} ${count === 1 ? "fil" : "filer"}`;
}

function timingText(timing: SessionTimingView): string {
  return timing.timing === "next"
    ? `Neste · ${timing.label.toLowerCase()}`
    : timing.label;
}

function TimingChip({ timing }: Readonly<{ timing: SessionTimingView }>) {
  const active = timing.timing === "next" || timing.timing === "ongoing";
  return (
    <span className={`${styles.timing} ${active ? styles.timingActive : ""}`}>
      {timingText(timing)}
    </span>
  );
}

/** Oversikten: oppmøte på én linje, så én knapp per samling. */
export function SessionsOverview({
  attendance,
  items,
  shared,
}: Readonly<{
  attendance: (Tone & { percentage: number }) | null;
  items: readonly SessionListItem[];
  shared: Readonly<{ count: number; href: string }> | null;
}>) {
  return (
    <>
      {attendance ? (
        <section
          aria-labelledby="attendance-title"
          className={styles.attendanceBar}
        >
          <h2 className={styles.attendanceLabel} id="attendance-title">
            Oppmøte
          </h2>
          <div className={styles.attendanceProgress}>
            <Progress
              ariaLabel="Ditt oppmøte mot 80 %-kravet"
              label="Ditt oppmøte"
              value={attendance.percentage}
            />
          </div>
          <Status tone={attendance.tone}>{attendance.label}</Status>
          <p className={styles.attendanceRule}>
            Krav: minst 80 % av de obligatoriske samlingene.
          </p>
        </section>
      ) : null}

      <nav aria-label="Samlingene i kurset">
        {/* role="list": WebKit fjerner listesemantikken når list-style er
            none, og da hører VoiceOver løse rader uten antall. */}
        <ul className={styles.list} role="list">
          {items.map((item) => {
            const rowClass = [
              styles.row,
              item.timing?.timing === "next" ||
              item.timing?.timing === "ongoing"
                ? styles.rowNext
                : "",
              item.timing?.timing === "past" ? styles.rowPast : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <li id={`session-${item.id}`} key={item.id}>
                <Link className={rowClass} href={item.href}>
                  <span aria-hidden="true" className={styles.tile}>
                    <strong>{item.tile?.days ?? "–"}</strong>
                    <span>{item.tile?.month ?? ""}</span>
                  </span>
                  <span className={styles.rowCopy}>
                    <strong className={styles.rowTitle}>
                      {item.title}
                      {item.isYouthDrive ? (
                        <span className={styles.youthDrive}>Ungdomsdriven</span>
                      ) : null}
                    </strong>
                    <span className={styles.rowMeta}>
                      {[item.scheduleLabel, item.locationText]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className={styles.rowFacts}>
                    {/* Bare neste samling får nedtelling; datoflisa holder
                        for resten. Føringen vises når samlingen er holdt. */}
                    {item.timing?.timing === "next" ||
                    item.timing?.timing === "ongoing" ? (
                      <TimingChip timing={item.timing} />
                    ) : null}
                    {item.attendance && item.timing?.timing === "past" ? (
                      <Status tone={item.attendance.tone}>
                        {item.attendance.label}
                      </Status>
                    ) : null}
                    <span className={styles.files}>
                      {item.hasPresentation
                        ? `Presentasjon · ${fileCount(item.fileCount)}`
                        : item.fileCount > 0
                          ? fileCount(item.fileCount)
                          : "Ingen filer ennå"}
                    </span>
                  </span>
                  <ChevronIcon className={styles.chevron} />
                </Link>
              </li>
            );
          })}

          {shared ? (
            <li>
              <Link className={styles.row} href={shared.href}>
                <span aria-hidden="true" className={styles.tile}>
                  <strong>◇</strong>
                  <span>Kurs</span>
                </span>
                <span className={styles.rowCopy}>
                  <strong className={styles.rowTitle}>Felles for kurset</strong>
                  <span className={styles.rowMeta}>
                    Filer som gjelder hele kurset, ikke én samling
                  </span>
                </span>
                <span className={styles.rowFacts}>
                  <span className={styles.files}>
                    {fileCount(shared.count)}
                  </span>
                </span>
                <ChevronIcon className={styles.chevron} />
              </Link>
            </li>
          ) : null}
        </ul>
      </nav>
    </>
  );
}

export type SessionPrepTheme = Readonly<{
  id: string;
  title: string;
  href: string;
  done: boolean;
  progress: string;
}>;

export type SessionPagerLink = Readonly<{ title: string; href: string }>;

export type SessionDetailView = Readonly<{
  courseTitle: string;
  backHref: string;
  /** «Samling 1 av 2», «Ungdomsdriven» eller «Hele kurset». */
  kicker: string;
  title: string;
  timing: SessionTimingView | null;
  /** Null for «Felles for kurset», som ikke er en samling. */
  info: Readonly<{
    scheduleLabel: string;
    locationText: string | null;
    countsTowardAttendance: boolean;
    attendance: (Tone & { note: string | null }) | null;
  }> | null;
  presentations: readonly StudentResourceView[];
  otherFiles: readonly StudentResourceView[];
  prepare: readonly SessionPrepTheme[];
  previous: SessionPagerLink | null;
  next: SessionPagerLink | null;
}>;

/** Én samlings egen side: presentasjon, informasjon, forberedelse og filer. */
export function SessionDetail({ view }: Readonly<{ view: SessionDetailView }>) {
  const isSession = view.info !== null;

  return (
    <>
      <Link className={styles.back} href={view.backHref}>
        <BackIcon className={styles.backIcon} />
        Alle samlinger
      </Link>

      <header className={styles.detailHeader}>
        <span className={styles.eyebrow}>
          {view.kicker} · {view.courseTitle}
        </span>
        <div className={styles.titleRow}>
          <h1>{view.title}</h1>
          {view.timing ? <TimingChip timing={view.timing} /> : null}
        </div>
        {view.info ? (
          <p className={styles.detailMeta}>
            {[view.info.scheduleLabel, view.info.locationText]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
      </header>

      <div className={isSession ? styles.detailGrid : undefined}>
        <div className={styles.detailMain}>
          {isSession ? (
            <section
              aria-labelledby="presentation-title"
              className={styles.panel}
            >
              <h2 className={styles.panelTitle} id="presentation-title">
                Presentasjon
              </h2>
              {view.presentations.length ? (
                <ResourceLinkList resources={view.presentations} />
              ) : (
                <p className={styles.empty}>
                  Kurslæreren legger ut presentasjonen her.
                </p>
              )}
            </section>
          ) : null}

          <section aria-labelledby="files-title" className={styles.panel}>
            <h2 className={styles.panelTitle} id="files-title">
              {isSession ? "Andre filer" : "Filer"}
            </h2>
            {view.otherFiles.length ? (
              <ResourceLinkList resources={view.otherFiles} />
            ) : (
              <p className={styles.empty}>Ingen andre filer er lagt ut.</p>
            )}
          </section>
        </div>

        {view.info ? (
          <aside className={styles.detailSide}>
            <section aria-labelledby="info-title" className={styles.panel}>
              <h2 className={styles.panelTitle} id="info-title">
                Informasjon
              </h2>
              <dl className={styles.facts}>
                <div>
                  <dt>Når</dt>
                  <dd>{view.info.scheduleLabel}</dd>
                </div>
                <div>
                  <dt>Hvor</dt>
                  <dd>{view.info.locationText ?? "Kommer"}</dd>
                </div>
                <div>
                  <dt>Oppmøte</dt>
                  <dd>
                    {view.info.countsTowardAttendance
                      ? "Obligatorisk, teller mot 80 %"
                      : "Teller ikke mot oppmøtekravet"}
                  </dd>
                </div>
                {view.info.attendance ? (
                  <div>
                    <dt>Din føring</dt>
                    <dd>
                      <Status tone={view.info.attendance.tone}>
                        {view.info.attendance.label}
                      </Status>
                      {view.info.attendance.note ? (
                        <small>{view.info.attendance.note}</small>
                      ) : null}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </section>

            {view.prepare.length ? (
              <section aria-labelledby="prepare-title" className={styles.panel}>
                <h2 className={styles.panelTitle} id="prepare-title">
                  Før samlingen
                </h2>
                <ul className={styles.prepList} role="list">
                  {view.prepare.map((theme) => (
                    <li key={theme.id}>
                      <Link className={styles.prepRow} href={theme.href}>
                        <Tick done={theme.done} />
                        <span className={styles.prepTitle}>{theme.title}</span>
                        <span className={styles.prepCount}>
                          {theme.progress}
                        </span>
                        <ChevronIcon className={styles.chevron} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </aside>
        ) : null}
      </div>

      {view.previous || view.next ? (
        <nav aria-label="Andre samlinger" className={styles.pager}>
          {view.previous ? (
            <Link className={styles.pagerLink} href={view.previous.href}>
              <small>Forrige</small>
              <span>{view.previous.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {view.next ? (
            <Link
              className={`${styles.pagerLink} ${styles.pagerNext}`}
              href={view.next.href}
            >
              <small>Neste</small>
              <span>{view.next.title}</span>
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
