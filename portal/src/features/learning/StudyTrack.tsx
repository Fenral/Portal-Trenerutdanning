import Link from "next/link";
import type React from "react";

import { DEADLINE_STATUS_LABEL, deadlineStatus } from "./deadline-status";
import {
  layoutStudyTrack,
  type PlacedNode,
  type PlacedTrackFlag,
} from "./study-track-layout";
import type {
  StudyTrackView,
  TrackFlag,
  TrackNode,
  TrackState,
} from "./study-track";

import styles from "./StudyTrack.module.css";

const stateLabels: Readonly<Record<TrackState, string>> = {
  done: "Gjennomført",
  pending_review: "Til vurdering",
  revision_required: "Må utbedres",
  failed: "Ikke bestått",
  current: "Neste",
  upcoming: DEADLINE_STATUS_LABEL.upcoming,
  overdue: "Forfalt",
};

const flagKindLabels: Readonly<Record<TrackFlag["kind"], string>> = {
  deadline: "Innlevering",
  practice: "Praksis",
  milestone: "Prøve",
};

/** Merket. Fargen sier hva slags krav det er; tilstanden står i tekst. */
function Marker({ kind }: { kind: TrackFlag["kind"] }) {
  return (
    <svg
      aria-hidden="true"
      className={styles.marker}
      data-kind={kind}
      viewBox="0 0 10 10"
    >
      <rect height="10" rx="2" width="10" />
    </svg>
  );
}

function NodeIcon({ node }: { node: TrackNode }) {
  if (node.state === "done") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20">
        <path d="M5 10.5 8.5 14 15 6.5" />
      </svg>
    );
  }

  if (node.kind === "goal") {
    // Et diplomark, som er det løpet ender med.
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20">
        <path d="M5 3h10v14H5zM8 7h4M8 10h4" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="3.5" />
    </svg>
  );
}

/**
 * Flaggets tilstand med samme fristregel som resten av portalen. «Kommende»
 * er normaltilstanden og vises ikke: når alt står som «Kommende» drukner
 * det som faktisk krever noe (Frist snart, Må utbedres, Ikke bestått).
 */
function flagStateLabel(flag: TrackFlag, now: Date): string | null {
  if (flag.state === "upcoming" && flag.dateIso) {
    const status = deadlineStatus({ deadline: flag.dateIso, now });
    if (status === "upcoming") return null;
    if (status) return DEADLINE_STATUS_LABEL[status];
  }
  // Sivert ba 16.12.2026 om at «Forfalt» ikke vises; fristen står allerede
  // som dato på flagget.
  if (flag.state === "overdue" || flag.state === "upcoming") return null;
  return stateLabels[flag.state];
}

/** «Nå» eller «Om 38 dager» for samlingen du er ved; «Kommende» vises ikke. */
function nodeStateLabel(node: TrackNode): string | null {
  if (node.state === "current") {
    const days = node.daysUntil ?? 0;
    if (node.ongoing) return "Nå";
    if (days <= 0) return "I dag";
    return days === 1 ? "I morgen" : `Om ${days} dager`;
  }
  if (node.state === "upcoming") return null;
  return stateLabels[node.state];
}

function Flag({ flag, now }: { flag: TrackFlag; now: Date }) {
  const state = flagStateLabel(flag, now);
  return (
    <Link
      className={styles.flag}
      data-kind={flag.kind}
      data-state={flag.state}
      href={flag.href}
    >
      <Marker kind={flag.kind} />
      {/* «Uten frist» står alt i overskriften over disse. */}
      {flag.dateIso ? (
        <span className={styles.flagDate}>{flag.dateLabel}</span>
      ) : null}
      <strong className={styles.flagTitle}>
        <span className="nivaa-sr-only">{flagKindLabels[flag.kind]}: </span>
        {flag.title}
      </strong>
      {flag.detail ? (
        <small className={styles.flagDetail}>{flag.detail}</small>
      ) : null}
      {state ? <small className={styles.flagState}>{state}</small> : null}
    </Link>
  );
}

const percent = (value: number) => `${(value * 100).toFixed(3)}%`;

/**
 * Ett flagg på tidsaksen. Stilken går fra hovedlinja, der datoen ligger
 * mellom samlingene, og ned til vimpelen. Når pekeren eller fokus står på
 * flagget, får stilken flaggets farge og en prikk på linja. Det som er ferdig
 * og passert, er bare et merke på linja.
 */
function PlacedFlag({ item, now }: { item: PlacedTrackFlag; now: Date }) {
  return (
    <li
      className={styles.placed}
      data-compact={item.compact || undefined}
      data-kind={item.flag.kind}
      style={
        {
          "--x": percent(item.x),
          "--lane": item.lane,
          "--width": percent(item.width),
        } as React.CSSProperties
      }
    >
      <span aria-hidden="true" className={styles.stick} />
      <Flag flag={item.flag} now={now} />
    </li>
  );
}

function Node({ item: { compact, node, x } }: { item: PlacedNode }) {
  const state = nodeStateLabel(node);
  return (
    <Link
      aria-current={node.state === "current" ? "step" : undefined}
      className={styles.node}
      data-compact={compact || undefined}
      data-kind={node.kind}
      data-state={node.state}
      href={node.href}
      style={{ "--x": percent(x) } as React.CSSProperties}
    >
      <span className={styles.nodeDate}>
        {node.state === "current" ? (
          <span className={styles.sign}>
            <small>{node.ongoing ? "Denne samlingen" : "Neste samling"}</small>{" "}
            {node.dateLabel}
          </span>
        ) : (
          node.dateLabel
        )}
      </span>
      <span className={styles.nodeMark}>
        <NodeIcon node={node} />
      </span>
      <span className={styles.nodeBody}>
        <strong>{node.title}</strong>
        {/* Stedet står på samlingssiden, og haken i merket sier
            «Gjennomført». */}
        {node.subtitle ? (
          <span className="nivaa-sr-only"> {node.subtitle}. </span>
        ) : null}
        {state ? (
          <small
            className={
              node.state === "done" ? "nivaa-sr-only" : styles.nodeState
            }
          >
            {state}
          </small>
        ) : null}
      </span>
    </Link>
  );
}

/**
 * Hele studieløpet som én tidslinje. Horisontal på desktop, skalert til
 * bredden av kortet; under 78rem
 * legger CSS-en den om til en vertikal liste — en horisontal tidslinje på
 * mobil blir enten uleselig eller en scrollfelle.
 */
export function StudyTrack({
  headingId,
  subheadingLevel = 2,
  track,
}: Readonly<{
  headingId: string;
  /**
   * Nivået på «Krav uten frist». 2 når løpet står rett under sidens h1
   * (Tidslinje), 3 når det ligger under en egen h2 (kurslærerens Pensum).
   */
  subheadingLevel?: 2 | 3;
  track: StudyTrackView;
}>) {
  const now = new Date();
  const SubHeading = subheadingLevel === 3 ? "h3" : "h2";
  const layout = layoutStudyTrack(track, now);
  const kinds = (["deadline", "practice", "milestone"] as const).filter(
    (kind) => track.flags.some((flag) => flag.kind === kind),
  );

  return (
    <div className={styles.track}>
      <p className="nivaa-sr-only">
        I dag er det {track.todayLabel}.
        {track.nextLabel ? ` Neste: ${track.nextLabel}.` : null}
      </p>

      {/* Tidslinjen skaleres til bredden av kortet, så hele løpet ses uten
          å scrolle. */}
      <div className={styles.scroller}>
        <ol
          aria-labelledby={headingId}
          className={styles.rail}
          style={
            {
              "--rows": layout.rows,
              "--body-width": percent(layout.bodyWidth),
            } as React.CSSProperties
          }
        >
          {layout.segments.map((segment) => (
            <li
              className={styles.column}
              data-compact={segment.node?.compact || undefined}
              data-filled={segment.filled || undefined}
              key={segment.id}
              style={
                {
                  "--from": percent(segment.from),
                  "--length": percent(segment.to - segment.from),
                } as React.CSSProperties
              }
            >
              <span aria-hidden="true" className={styles.railLine} />
              {segment.today ? (
                <span className={styles.today}>
                  <span>
                    I dag
                    <span className={styles.todayDate}>
                      , {track.todayLabel}
                    </span>
                  </span>
                </span>
              ) : null}
              {segment.node ? <Node item={segment.node} /> : null}
              {segment.flags.length > 0 ? (
                <ul className={styles.flags}>
                  {segment.flags.map((item) => (
                    <PlacedFlag item={item} key={item.flag.id} now={now} />
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      {kinds.length > 0 ? (
        <ul aria-label="Fargene på flaggene" className={styles.legend}>
          {kinds.map((kind) => (
            <li key={kind}>
              <Marker kind={kind} />
              {flagKindLabels[kind]}
            </li>
          ))}
        </ul>
      ) : null}

      {track.undated.length > 0 ? (
        <div className={styles.undated}>
          <SubHeading className="nivaa-eyebrow">Krav uten frist</SubHeading>
          <ul>
            {track.undated.map((flag) => (
              <li key={flag.id}>
                <Flag flag={flag} now={now} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
