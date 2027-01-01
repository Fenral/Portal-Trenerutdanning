"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Status } from "@/components/ui/Status";
import { withTeacherScope } from "@/features/access/teacher-scope";
import {
  NO_FIGURES,
  type ParticipantFigures,
} from "@/features/attendance/participant-table-data";
import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";
import { matchesName } from "@/features/courses/name-search";
import {
  NO_FOLLOW_UP_SIGNAL,
  type FollowUpLevel,
  type FollowUpSignal,
} from "@/features/pace/follow-up";
import {
  attendanceAnswer,
  examAnswer,
  pensumAnswer,
  practiceAnswer,
  issuedAnswer,
  svarProps,
} from "@/features/studieplan/answers";

import { ParticipantPanel } from "./participant-panel";
import styles from "./participants.module.css";

type SortKey =
  "name" | "status" | "club" | "attendance" | "progress" | "practice" | "exams";
type Sort = Readonly<{
  key: SortKey;
  direction: "ascending" | "descending";
}>;

/** Første klikk på en kolonne viser det læreren leter etter øverst. */
const FIRST_DIRECTION: Readonly<Record<SortKey, Sort["direction"]>> = {
  name: "ascending",
  status: "descending",
  club: "ascending",
  attendance: "ascending",
  progress: "ascending",
  practice: "ascending",
  exams: "ascending",
};

const LEVELS: ReadonlyArray<{ level: FollowUpLevel; label: string }> = [
  { level: "followUp", label: "Må følges opp" },
  { level: "watch", label: "Litt bak" },
  { level: "ok", label: "I rute" },
];

/** «Demonstration Ability Test (DAT)» får plass i en smal kolonne som «DAT». */
export function shortExamTitle(title: string): string {
  return /\(([^()]{2,8})\)\s*$/.exec(title)?.[1] ?? title;
}

/**
 * Anbefalt rekkefølge: de alvorligste først. Med kravfilter kommer de som
 * mangler kravet først, deretter alvorlighet. Sorteringen er stabil, så like
 * rader beholder rekkefølgen fra serveren.
 */
export function sortBySeverity<
  T extends Readonly<{
    signal: FollowUpSignal;
    kravActivity: Readonly<{ completed: boolean }> | null;
  }>,
>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (left, right) =>
      Number(left.kravActivity?.completed ?? false) -
        Number(right.kravActivity?.completed ?? false) ||
      right.signal.severity - left.signal.severity,
  );
}

/**
 * Arbeidskravet (aktiviteten) fra løpsoversiktens ?krav=-lenke, slik denne
 * deltakeren har det — eller null når deltakeren ikke har kravet i sitt løp
 * (annet kull). Eksportert for fil-skopet test av filterlogikken.
 */
export function kravActivityFor(
  participant: TeacherParticipantListItem,
  kravId: string,
): Readonly<{ id: string; title: string; completed: boolean }> | null {
  for (const learningModule of participant.modules) {
    for (const activity of learningModule.activities) {
      if (activity.id === kravId) return activity;
    }
  }
  return null;
}

type Row = Readonly<{
  participant: TeacherParticipantListItem;
  figures: ParticipantFigures;
  kravActivity: Readonly<{ completed: boolean }> | null;
  /** Valgt modul, ellers pensum; null når deltakeren ikke har noe pensum. */
  percentage: number | null;
  signal: FollowUpSignal;
}>;

function practiceRatio({ practice }: ParticipantFigures): number {
  return practice ? practice.loggedMinutes / practice.requiredMinutes : -1;
}

function passedExams({ exams }: ParticipantFigures): number {
  return exams.filter((exam) => exam.passed).length;
}

function compare(key: Exclude<SortKey, "status">, left: Row, right: Row) {
  const byName = left.participant.studentName.localeCompare(
    right.participant.studentName,
    "nb-NO",
  );
  switch (key) {
    case "name":
      return byName;
    case "club":
      return left.participant.clubName.localeCompare(
        right.participant.clubName,
        "nb-NO",
      );
    case "attendance":
      return (
        left.participant.attendancePercentage -
        right.participant.attendancePercentage
      );
    case "progress":
      return left.kravActivity && right.kravActivity
        ? Number(left.kravActivity.completed) -
            Number(right.kravActivity.completed)
        : (left.percentage ?? -1) - (right.percentage ?? -1);
    case "practice":
      return practiceRatio(left.figures) - practiceRatio(right.figures);
    case "exams":
      return passedExams(left.figures) - passedExams(right.figures);
  }
}

function sortRows(rows: readonly Row[], sort: Sort): Row[] {
  if (sort.key === "status") {
    const severe = sortBySeverity(rows);
    return sort.direction === "descending" ? severe : severe.reverse();
  }
  const { key } = sort;
  const sign = sort.direction === "ascending" ? 1 : -1;
  return [...rows].sort((left, right) => sign * compare(key, left, right));
}

function SortHeader({
  children,
  className,
  column,
  onSort,
  sort,
}: Readonly<{
  children: ReactNode;
  className?: string;
  column: SortKey;
  onSort: (column: SortKey) => void;
  sort: Sort;
}>) {
  const active = sort.key === column;
  return (
    <th
      aria-sort={active ? sort.direction : undefined}
      className={className}
      scope="col"
    >
      <button onClick={() => onSort(column)} type="button">
        {children}
        <svg aria-hidden="true" viewBox="0 0 12 12">
          <path d="M3 5l3-3 3 3M3 8l3 3 3-3" />
        </svg>
      </button>
    </th>
  );
}

export function ParticipantList({
  courseRunId = null,
  figuresByEnrollment = {},
  followUpByEnrollment,
  initialEnrollmentId = null,
  kravId = null,
  participants,
}: Readonly<{
  /** Kurset i ?kurs=, så lenkene beholder kursvalget. */
  courseRunId?: string | null;
  /** Pensum, praksis og eksamen per påmelding. */
  figuresByEnrollment?: Readonly<Record<string, ParticipantFigures>>;
  /** Oppfølgingssignal per påmelding, fra `loadFollowUpByEnrollment`. */
  followUpByEnrollment: Readonly<Record<string, FollowUpSignal>>;
  /** Deltakeren i ?deltaker=, åpen i sidefeltet når siden lastes. */
  initialEnrollmentId?: string | null;
  /** Aktivitets-id fra ?krav= — filtrerer lista til kullet med kravet. */
  kravId?: string | null;
  participants: readonly TeacherParticipantListItem[];
}>) {
  const [nameQuery, setNameQuery] = useState("");
  const [selectedModuleId, setSelectedModuleId] = useState("all");
  const [level, setLevel] = useState<FollowUpLevel | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState<Sort>({
    key: "status",
    direction: "descending",
  });
  const [openId, setOpenId] = useState(initialEnrollmentId);
  const filterId = useId();
  const panelId = useId();
  const tableRef = useRef<HTMLTableElement>(null);

  const countByLevel = (wanted: FollowUpLevel) =>
    participants.filter(
      (participant) =>
        (followUpByEnrollment[participant.enrollmentId] ?? NO_FOLLOW_UP_SIGNAL)
          .level === wanted,
    ).length;
  const moduleOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const participant of participants) {
      for (const learningModule of participant.modules) {
        options.set(learningModule.id, learningModule.title);
      }
    }
    return [...options].map(([id, title]) => ({ id, title }));
  }, [participants]);

  // Billig lineærskann; React Compiler memoiserer komponenten som helhet.
  let krav: Readonly<{ id: string; title: string }> | null = null;
  if (kravId) {
    for (const participant of participants) {
      const activity = kravActivityFor(participant, kravId);
      if (activity) {
        krav = { id: kravId, title: activity.title };
        break;
      }
    }
  }

  const allRows = participants.map((participant) => {
    const figures = figuresByEnrollment[participant.enrollmentId] ?? NO_FIGURES;
    const selectedModule = participant.modules.find(
      (learningModule) => learningModule.id === selectedModuleId,
    );
    return {
      participant,
      figures,
      hasModule: selectedModule !== undefined,
      kravActivity: krav ? kravActivityFor(participant, krav.id) : null,
      percentage: selectedModule?.percentage ?? figures.pensumPercentage,
      signal:
        followUpByEnrollment[participant.enrollmentId] ?? NO_FOLLOW_UP_SIGNAL,
    };
  });
  const rows = sortRows(
    allRows
      // ?krav= avgrenser til deltakerne som faktisk har kravet i sitt løp.
      .filter((row) => krav === null || row.kravActivity !== null)
      .filter((row) => selectedModuleId === "all" || row.hasModule)
      .filter((row) => level === null || row.signal.level === level)
      .filter((row) => matchesName(row.participant.studentName, nameQuery)),
    sort,
  );
  const openRow = allRows.find(
    (row) => row.participant.enrollmentId === openId,
  );

  const progressTitle = krav
    ? "Arbeidskrav"
    : (moduleOptions.find((option) => option.id === selectedModuleId)?.title ??
      "Pensum");
  const hasPractice = allRows.some((row) => row.figures.practice !== null);
  const hasExams = allRows.some((row) => row.figures.exams.length > 0);
  // Eksamener kurslæreren selv registrerer (DAT) får sin egen kolonne.
  const registerExams =
    allRows
      .find((row) => row.figures.exams.length > 0)
      ?.figures.exams.filter((exam) => exam.registerHere) ?? [];
  const activeFilters =
    Number(level !== null) + Number(selectedModuleId !== "all");

  const changeSort = (key: SortKey) =>
    setSort((current) => ({
      key,
      direction:
        current.key !== key
          ? FIRST_DIRECTION[key]
          : current.direction === "ascending"
            ? "descending"
            : "ascending",
    }));

  const close = () => {
    const button = tableRef.current?.querySelector<HTMLButtonElement>(
      `[data-open-panel="${openId}"]`,
    );
    setOpenId(null);
    button?.focus();
  };

  useEffect(() => {
    if (openId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  /** Hele raden åpner sidefeltet, men lenker og knapper i den gjør sitt. */
  const openFromRow = (
    event: MouseEvent<HTMLTableRowElement>,
    enrollmentId: string,
  ) => {
    if ((event.target as Element).closest("a, button")) return;
    setOpenId(enrollmentId);
  };

  return (
    <>
      <header className={styles.toolbar}>
        <h1>Deltakere</h1>
        <label className={styles.search}>
          <span className="nivaa-sr-only">Søk på navn</span>
          <input
            autoComplete="off"
            onChange={(event) => setNameQuery(event.target.value)}
            placeholder="Søk"
            type="search"
            value={nameQuery}
          />
        </label>
        <button
          aria-controls={filterId}
          aria-expanded={filtersOpen}
          className="nivaa-button nivaa-button--secondary"
          onClick={() => setFiltersOpen((open) => !open)}
          type="button"
        >
          Filter{activeFilters > 0 ? ` (${activeFilters})` : ""}
        </button>
        <Link
          className={`nivaa-button nivaa-button--primary ${styles.main}`}
          href={withTeacherScope("/teacher/attendance", courseRunId)}
        >
          Før oppmøte
        </Link>
        {/* UU-06: filtrering uten tilbakemelding er usynlig for den som
            ikke ser lista endre seg. Telleren er derfor en live-region. */}
        <span aria-live="polite" className="nivaa-sr-only" role="status">
          {rows.length} deltakere vist
        </span>
      </header>

      <section
        aria-label="Filtrer deltakere"
        className={styles.filters}
        hidden={!filtersOpen}
        id={filterId}
      >
        {LEVELS.map((option) => (
          <button
            aria-pressed={level === option.level}
            className={styles.chip}
            key={option.level}
            onClick={() =>
              setLevel((current) =>
                current === option.level ? null : option.level,
              )
            }
            type="button"
          >
            {option.label} ({countByLevel(option.level)})
          </button>
        ))}
        {krav === null ? (
          <label>
            <span className="nivaa-sr-only">Vis modul</span>
            <select
              onChange={(event) => setSelectedModuleId(event.target.value)}
              value={selectedModuleId}
            >
              <option value="all">Alle moduler</option>
              {moduleOptions.map((learningModule) => (
                <option key={learningModule.id} value={learningModule.id}>
                  {learningModule.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </section>

      {kravId ? (
        <p className={styles.kravNotice}>
          {krav ? <strong>{krav.title}</strong> : <>Fant ikke arbeidskravet.</>}{" "}
          <Link href={withTeacherScope("/teacher/participants", courseRunId)}>
            Vis alle
          </Link>
        </p>
      ) : null}

      <div className={styles.layout} data-open={openRow ? "true" : undefined}>
        <section aria-label="Deltakerliste" className={styles.tableArea}>
          <table className={styles.table} ref={tableRef}>
            <thead>
              <tr>
                <SortHeader column="name" onSort={changeSort} sort={sort}>
                  Navn
                </SortHeader>
                <SortHeader column="status" onSort={changeSort} sort={sort}>
                  Status
                </SortHeader>
                <SortHeader
                  className={styles.club}
                  column="club"
                  onSort={changeSort}
                  sort={sort}
                >
                  Klubb
                </SortHeader>
                <SortHeader column="attendance" onSort={changeSort} sort={sort}>
                  Oppmøte
                </SortHeader>
                <SortHeader
                  className={
                    krav || selectedModuleId !== "all"
                      ? undefined
                      : styles.pensum
                  }
                  column="progress"
                  onSort={changeSort}
                  sort={sort}
                >
                  {progressTitle}
                </SortHeader>
                {hasPractice ? (
                  <SortHeader
                    className={styles.practice}
                    column="practice"
                    onSort={changeSort}
                    sort={sort}
                  >
                    Praksis
                  </SortHeader>
                ) : null}
                {registerExams.map((exam) => (
                  <th
                    className={styles.exam}
                    key={exam.activityId}
                    scope="col"
                    title={exam.title}
                  >
                    {shortExamTitle(exam.title)}
                  </th>
                ))}
                {hasExams ? (
                  <SortHeader
                    className={styles.exam}
                    column="exams"
                    onSort={changeSort}
                    sort={sort}
                  >
                    Eksamen
                  </SortHeader>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map(
                ({
                  figures,
                  kravActivity,
                  participant,
                  percentage,
                  signal,
                }) => {
                  const { enrollmentId, studentName } = participant;
                  const open = enrollmentId === openId;
                  const reasons = signal.reasons.map((reason) => reason.detail);
                  // Fullført kurs (diplom): alle kravene er fullført.
                  const issued = participant.status === "completed";
                  const attendance = attendanceAnswer({
                    recorded: participant.attendanceRecordedSessionCount > 0,
                    percentage: participant.attendancePercentage,
                    met: issued || participant.attendanceMet,
                  });
                  const pensum = issuedAnswer(
                    pensumAnswer(figures.pensum.done, figures.pensum.total),
                    issued,
                  );
                  const practice = figures.practice
                    ? practiceAnswer(
                        figures.practice.loggedMinutes,
                        figures.practice.requiredMinutes,
                        issued || figures.practice.approved,
                      )
                    : null;
                  const exams = issuedAnswer(
                    examAnswer(passedExams(figures), figures.exams.length),
                    issued,
                  );
                  return (
                    <tr
                      data-deltaker={enrollmentId}
                      data-open={open ? "true" : undefined}
                      data-sort-percentage={percentage ?? undefined}
                      key={enrollmentId}
                      onClick={(event) => openFromRow(event, enrollmentId)}
                    >
                      <th scope="row">
                        <button
                          aria-controls={open ? panelId : undefined}
                          aria-expanded={open}
                          data-open-panel={enrollmentId}
                          onClick={() => setOpenId(open ? null : enrollmentId)}
                          type="button"
                        >
                          {studentName}
                        </button>
                      </th>
                      <td
                        data-level={signal.level}
                        title={reasons.join("\n") || undefined}
                      >
                        <span {...svarProps("status", { value: signal.level })}>
                          <Status tone={signal.tone}>{signal.label}</Status>
                        </span>
                        {reasons.length > 0 ? (
                          <span className="nivaa-sr-only">
                            {reasons.join(", ")}
                          </span>
                        ) : null}
                      </td>
                      <td className={styles.club}>{participant.clubName}</td>
                      <td {...svarProps("oppmote", { done: attendance.done })}>
                        {attendance.text}
                      </td>
                      <td
                        className={
                          krav || selectedModuleId !== "all"
                            ? undefined
                            : styles.pensum
                        }
                      >
                        {kravActivity ? (
                          <Status
                            tone={
                              kravActivity.completed ? "success" : "warning"
                            }
                          >
                            {kravActivity.completed ? "Fullført" : "Gjenstår"}
                          </Status>
                        ) : selectedModuleId !== "all" ? (
                          percentage === null ? null : (
                            `${percentage} %`
                          )
                        ) : figures.pensum.total === 0 ? null : (
                          <span {...svarProps("pensum", { done: pensum.done })}>
                            {pensum.text}
                          </span>
                        )}
                      </td>
                      {hasPractice ? (
                        <td className={styles.practice}>
                          {practice ? (
                            <span
                              {...svarProps("praksis", { done: practice.done })}
                            >
                              {practice.text}
                            </span>
                          ) : null}
                        </td>
                      ) : null}
                      {registerExams.map(({ activityId }) => {
                        const cell = figures.exams.find(
                          (exam) => exam.activityId === activityId,
                        );
                        return (
                          <td className={styles.exam} key={activityId}>
                            {cell ? (
                              <button
                                aria-label={`${shortExamTitle(cell.title)} for ${studentName}: ${cell.label}`}
                                className={styles.examButton}
                                data-tone={cell.tone}
                                onClick={() => setOpenId(enrollmentId)}
                                type="button"
                              >
                                {cell.label}
                              </button>
                            ) : null}
                          </td>
                        );
                      })}
                      {hasExams ? (
                        <td
                          className={styles.exam}
                          {...svarProps("eksamen", { done: exams.done })}
                        >
                          {exams.text}
                        </td>
                      ) : null}
                    </tr>
                  );
                },
              )}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <p className={styles.empty}>
              {participants.length === 0
                ? "Ingen deltakere ennå."
                : "Ingen treff."}
            </p>
          ) : null}
        </section>

        {openRow ? (
          <ParticipantPanel
            figures={openRow.figures}
            id={panelId}
            key={openRow.participant.enrollmentId}
            onClose={close}
            participant={openRow.participant}
            signal={openRow.signal}
          />
        ) : null}
      </div>
    </>
  );
}
