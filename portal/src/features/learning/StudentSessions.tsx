import Link from "next/link";
import type { ReactNode } from "react";

import { Progress } from "@/components/ui/Progress";
import { Status, type StatusTone } from "@/components/ui/Status";
import type { StudentAttendanceSummary } from "@/features/attendance/student-overview";
import type { StudentResourceView } from "@/features/content/student-data";

import { ResourceLinkList } from "./StudentResources";
import { Tick } from "./Tick";
import { BackIcon, ChevronIcon, ExternalIcon } from "./icons";
import type { SessionTimingView } from "./session-pages";
import type { ProgramItemWithLink } from "./session-program";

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
  programCount: number;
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
  attendance: StudentAttendanceSummary | null;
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
            {attendance.percentage === null ? (
              <div className="nivaa-progress__label">
                <span>{attendance.basis}</span>
                <strong>
                  <span aria-hidden="true">–</span>
                  <span className="nivaa-sr-only">Ingen prosent ennå</span>
                </strong>
              </div>
            ) : (
              <Progress
                ariaLabel="Ditt oppmøte så langt"
                label={attendance.basis}
                value={attendance.percentage}
              />
            )}
          </div>
          {attendance.status ? (
            <Status tone={attendance.status.tone}>
              {attendance.status.label}
            </Status>
          ) : null}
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
                      {[
                        item.programCount > 0 ? "Program" : null,
                        item.fileCount > 0 ? fileCount(item.fileCount) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Ikke lagt ut ennå"}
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

export type ProgramItemView = ProgramItemWithLink;

export type ProgramDayView = Readonly<{
  day: string;
  label: string;
  items: readonly ProgramItemView[];
}>;

export type SessionFileGroup = Readonly<{
  title: string;
  files: readonly StudentResourceView[];
}>;

export type SessionDetailView = Readonly<{
  courseTitle: string;
  backHref: string;
  backLabel?: string;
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
    note: string;
  }> | null;
  program: readonly ProgramDayView[];
  fileGroups: readonly SessionFileGroup[];
  prepare: readonly SessionPrepTheme[];
  previous: SessionPagerLink | null;
  next: SessionPagerLink | null;
}>;

/** Redigeringsflater kurslæreren får på samme side. */
export type SessionDetailSlots = Readonly<{
  notice?: ReactNode;
  noteEditor?: ReactNode;
  programItemEditor?: (item: ProgramItemView) => ReactNode;
  programAdd?: ReactNode;
  attendance?: ReactNode;
  /** Knapper ved tittelen, f.eks. kurslærerens «Presentasjon». */
  headerActions?: ReactNode;
}>;

const URL_IN_TEXT = /(https:\/\/[^\s]+)/g;

/** Fritekst med avsnitt og klikkbare https-lenker. */
function NoteText({ text }: Readonly<{ text: string }>) {
  return (
    <div className={styles.note}>
      {text.split(/\n{2,}/).map((paragraph, index) => (
        <p key={index}>
          {paragraph.split(URL_IN_TEXT).map((part, partIndex) =>
            part.startsWith("https://") ? (
              <a
                href={part}
                key={partIndex}
                rel="noopener noreferrer"
                target="_blank"
              >
                {part.replace(/^https:\/\//, "")}
              </a>
            ) : (
              part
            ),
          )}
        </p>
      ))}
    </div>
  );
}

function ProgramTitle({ item }: Readonly<{ item: ProgramItemView }>) {
  if (!item.link)
    return <strong className={styles.programTitle}>{item.title}</strong>;
  return (
    <a
      className={`nivaa-row-button ${styles.programTitle} ${styles.programLink}`}
      href={item.link.href}
      {...(item.link.external
        ? { rel: "noopener noreferrer", target: "_blank" }
        : {})}
    >
      {item.title}
      <span className={styles.linkHint}>
        {item.link.label}
        {item.link.external ? (
          <>
            <ExternalIcon className={styles.linkIcon} />
            <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
          </>
        ) : null}
      </span>
    </a>
  );
}

/** Programmet: én blokk per dag, klokkeslett i venstre spalte. */
function Program({
  days,
  itemEditor,
}: Readonly<{
  days: readonly ProgramDayView[];
  itemEditor?: (item: ProgramItemView) => ReactNode;
}>) {
  return (
    <div className={styles.programDays}>
      {days.map((day) => (
        <section
          aria-label={day.label}
          className={styles.programDay}
          key={day.day}
        >
          <h3 className={styles.programDayTitle}>{day.label}</h3>
          <ol className={styles.programList} role="list">
            {day.items.map((item) => (
              <li className={styles.programItem} key={item.id}>
                <span className={styles.programTime}>
                  {item.startTime}
                  {item.endTime ? <small>{item.endTime}</small> : null}
                </span>
                <span className={styles.programBody}>
                  <ProgramTitle item={item} />
                  {item.note ? (
                    <span className={styles.programNote}>{item.note}</span>
                  ) : null}
                  {itemEditor ? itemEditor(item) : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** Én samlings egen side: program, informasjon, forberedelse og filer. */
export function SessionDetail({
  view,
  slots = {},
}: Readonly<{ view: SessionDetailView; slots?: SessionDetailSlots }>) {
  const isSession = view.info !== null;
  const hasFiles = view.fileGroups.some((group) => group.files.length > 0);

  return (
    <>
      <Link className={styles.back} href={view.backHref}>
        <BackIcon className={styles.backIcon} />
        {view.backLabel ?? "Alle samlinger"}
      </Link>

      <header className={styles.detailHeader}>
        <span className={styles.eyebrow}>
          {view.kicker} · {view.courseTitle}
        </span>
        <div className={styles.titleRow}>
          <h1>{view.title}</h1>
          {view.timing ? <TimingChip timing={view.timing} /> : null}
          {slots.headerActions ? (
            <div className={styles.headerActions}>{slots.headerActions}</div>
          ) : null}
        </div>
        {view.info ? (
          <p className={styles.detailMeta}>
            {[view.info.scheduleLabel, view.info.locationText]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
      </header>

      {slots.notice}

      <div className={isSession ? styles.detailGrid : undefined}>
        <div className={styles.detailMain}>
          {isSession ? (
            <section aria-labelledby="program-title" className={styles.panel}>
              <h2 className={styles.panelTitle} id="program-title">
                Program
              </h2>
              {view.program.length ? (
                <Program
                  days={view.program}
                  itemEditor={slots.programItemEditor}
                />
              ) : (
                <p className={styles.empty}>
                  Kurslæreren legger ut programmet her.
                </p>
              )}
              {slots.programAdd}
            </section>
          ) : null}

          <section aria-labelledby="files-title" className={styles.panel}>
            <h2 className={styles.panelTitle} id="files-title">
              Filer
            </h2>
            {hasFiles ? (
              view.fileGroups
                .filter((group) => group.files.length > 0)
                .map((group) => (
                  <div className={styles.fileGroup} key={group.title}>
                    {view.fileGroups.length > 1 ? (
                      <h3 className={styles.fileGroupTitle}>{group.title}</h3>
                    ) : null}
                    <ResourceLinkList resources={group.files} />
                  </div>
                ))
            ) : (
              <p className={styles.empty}>Ingen filer er lagt ut.</p>
            )}
          </section>

          {slots.attendance}
        </div>

        {view.info ? (
          <aside className={styles.detailSide}>
            <section aria-labelledby="info-title" className={styles.panel}>
              <h2 className={styles.panelTitle} id="info-title">
                Informasjon
              </h2>
              {slots.noteEditor ??
                (view.info.note ? <NoteText text={view.info.note} /> : null)}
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
                <ul className={`nivaa-row-list ${styles.prepList}`} role="list">
                  {view.prepare.map((theme) => (
                    <li key={theme.id}>
                      <Link
                        className={`nivaa-row-button ${styles.prepRow}`}
                        href={theme.href}
                      >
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
