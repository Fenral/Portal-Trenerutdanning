"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { withTeacherScope } from "@/features/access/teacher-scope";
import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";
import { matchesName } from "@/features/courses/name-search";
import { countLabel } from "@/lib/plural";
import {
  NO_FOLLOW_UP_SIGNAL,
  type FollowUpSignal,
} from "@/features/pace/follow-up";

import { Status } from "@/components/ui/Status";

import styles from "./participants.module.css";

type SortMode = "recommended" | "progress-desc" | "progress-asc";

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

/**
 * UU-03: radens tilgjengelige navn må inneholde det raden faktisk viser.
 *
 * Tidligere sto det bare «Vis profil for Amalie Solberg». Et aria-label
 * OVERSTYRER innholdet, så alt det seende ser — tempo, progresjon, oppmøte —
 * forsvant for skjermleseren. Læreren skanner nettopp de tallene for å finne
 * hvem som trenger oppfølging.
 */
function rowLabel(
  row: Readonly<{
    attendancePercentage: number;
    kravLabel: string | null;
    paceLabel: string;
    reasons: readonly string[];
    percentage: number;
    studentName: string;
  }>,
): string {
  const progress =
    row.kravLabel === null
      ? `progresjon ${row.percentage} prosent`
      : `arbeidskrav ${row.kravLabel.toLowerCase()}`;
  return [
    row.studentName,
    row.paceLabel.toLowerCase(),
    ...row.reasons,
    progress,
    `oppmøte ${row.attendancePercentage} prosent`,
  ].join(", ");
}

export function ParticipantList({
  followUpByEnrollment,
  courseRunId = null,
  kravId = null,
  participants,
}: Readonly<{
  /** Oppfølgingssignal per påmelding, fra `loadFollowUpByEnrollment`. */
  followUpByEnrollment: Readonly<Record<string, FollowUpSignal>>;
  /** Kurset i ?kurs=, så lenkene beholder kursvalget. */
  courseRunId?: string | null;
  /** Aktivitets-id fra ?krav= — filtrerer lista til kullet med kravet. */
  kravId?: string | null;
  participants: readonly TeacherParticipantListItem[];
}>) {
  const [nameQuery, setNameQuery] = useState("");
  const [selectedModuleId, setSelectedModuleId] = useState("all");
  const [onlyFollowUp, setOnlyFollowUp] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("recommended");
  const followUpCount = participants.filter(
    (participant) =>
      followUpByEnrollment[participant.enrollmentId]?.level === "followUp",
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

  const rows = useMemo(() => {
    const visible = participants
      .map((participant) => {
        const selectedModule =
          selectedModuleId === "all"
            ? null
            : (participant.modules.find(
                (learningModule) => learningModule.id === selectedModuleId,
              ) ?? null);
        return {
          participant,
          selectedModule,
          kravActivity: krav ? kravActivityFor(participant, krav.id) : null,
          signal:
            followUpByEnrollment[participant.enrollmentId] ??
            NO_FOLLOW_UP_SIGNAL,
          percentage:
            selectedModule?.percentage ?? participant.progressPercentage,
        };
      })
      // ?krav= avgrenser til deltakerne som faktisk har kravet i sitt løp.
      .filter((row) => krav === null || row.kravActivity !== null)
      .filter(
        (row) => selectedModuleId === "all" || row.selectedModule !== null,
      )
      .filter((row) => !onlyFollowUp || row.signal.level === "followUp")
      .filter((row) => matchesName(row.participant.studentName, nameQuery));

    if (sortMode === "recommended") return sortBySeverity(visible);
    return visible.sort((left, right) => {
      const difference = left.percentage - right.percentage;
      if (difference !== 0) {
        return sortMode === "progress-asc" ? difference : -difference;
      }
      return left.participant.studentName.localeCompare(
        right.participant.studentName,
        "nb-NO",
      );
    });
  }, [
    krav,
    followUpByEnrollment,
    nameQuery,
    onlyFollowUp,
    participants,
    selectedModuleId,
    sortMode,
  ]);

  return (
    <>
      {kravId ? (
        <p className={styles.kravNotice}>
          {krav ? (
            <>
              Viser status for arbeidskravet <strong>{krav.title}</strong>,
              sortert med de som mangler det først.
            </>
          ) : (
            <>Fant ikke arbeidskravet lenken pekte på — viser alle deltakere.</>
          )}{" "}
          <Link href={withTeacherScope("/teacher/participants", courseRunId)}>
            Vis uten kravfilter
          </Link>
        </p>
      ) : null}

      <section aria-label="Filtrer deltakere" className={styles.listControls}>
        <label>
          <span>Søk på navn</span>
          <input
            autoComplete="off"
            onChange={(event) => setNameQuery(event.target.value)}
            placeholder="For eksempel Amalie"
            type="search"
            value={nameQuery}
          />
        </label>
        <label>
          <span>Vis modul</span>
          <select
            onChange={(event) => setSelectedModuleId(event.target.value)}
            value={selectedModuleId}
          >
            <option value="all">Total progresjon</option>
            {moduleOptions.map((learningModule) => (
              <option key={learningModule.id} value={learningModule.id}>
                {learningModule.title}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.followUpToggle}>
          <input
            checked={onlyFollowUp}
            onChange={(event) => setOnlyFollowUp(event.target.checked)}
            type="checkbox"
          />
          <span>Bare de som må følges opp ({followUpCount})</span>
        </label>
        <label>
          <span>Sorter deltakere</span>
          <select
            onChange={(event) => setSortMode(event.target.value as SortMode)}
            value={sortMode}
          >
            <option value="recommended">Mest alvorlig først</option>
            <option value="progress-desc">Mest gjennomført først</option>
            <option value="progress-asc">Minst gjennomført først</option>
          </select>
        </label>
        {/* UU-06: filtrering uten tilbakemelding er usynlig for den som
            ikke ser lista endre seg. Telleren er derfor en live-region. */}
        <strong aria-live="polite" role="status">
          {countLabel(rows.length, "deltaker", "deltakere")} vist
        </strong>
      </section>

      <section aria-label="Deltakerliste" className={styles.participantList}>
        {rows.map(
          ({
            kravActivity,
            participant,
            percentage,
            selectedModule,
            signal,
          }) => {
            const reasonText = signal.reasons
              .map((reason) => reason.text)
              .join(" · ");

            return (
              <Link
                aria-label={rowLabel({
                  attendancePercentage: participant.attendancePercentage,
                  kravLabel: kravActivity
                    ? `${kravActivity.completed ? "Fullført" : "Gjenstår"}`
                    : null,
                  paceLabel: signal.label,
                  reasons: signal.reasons.map((reason) => reason.detail),
                  percentage,
                  studentName: participant.studentName,
                })}
                className={styles.participantRow}
                data-sort-percentage={percentage}
                href={withTeacherScope(
                  `/teacher/participants/${participant.enrollmentId}`,
                  participant.courseRunId,
                )}
                key={participant.enrollmentId}
              >
                <div className={styles.participantIdentity}>
                  <strong>{participant.studentName}</strong>
                  <small>
                    {participant.clubName} · {participant.courseTitle}
                  </small>
                </div>
                {/* Merket alene sier ikke hva læreren skal gjøre. Grunnen
                    står ved siden av, på samme linje, så raden ikke vokser. */}
                <div
                  className={styles.signal}
                  data-level={signal.level}
                  title={
                    signal.reasons.length > 0
                      ? signal.reasons.map((reason) => reason.detail).join("\n")
                      : undefined
                  }
                >
                  <Status tone={signal.tone}>{signal.label}</Status>
                  {reasonText ? (
                    <small className={styles.signalReasons}>{reasonText}</small>
                  ) : null}
                </div>
                {kravActivity ? (
                  /* Kravfilteret svarer på «hvem mangler dette?», så kolonnen
                   viser kravstatus i stedet for total progresjon. */
                  <div className={styles.metric}>
                    <small>Arbeidskrav</small>
                    <Status
                      tone={kravActivity.completed ? "success" : "warning"}
                    >
                      {kravActivity.completed ? "Fullført" : "Gjenstår"}
                    </Status>
                  </div>
                ) : (
                  <div className={styles.metric}>
                    <small>{selectedModule?.title ?? "Progresjon"}</small>
                    <strong>{percentage} %</strong>
                    {selectedModule ? (
                      <small>
                        {selectedModule.completedCount} av{" "}
                        {selectedModule.totalCount}
                      </small>
                    ) : null}
                  </div>
                )}
                <div className={styles.metric}>
                  <small>Oppmøte</small>
                  <strong>{participant.attendancePercentage} %</strong>
                </div>
                <span className={styles.rowArrow} aria-hidden="true">
                  →
                </span>
              </Link>
            );
          },
        )}
      </section>
    </>
  );
}
