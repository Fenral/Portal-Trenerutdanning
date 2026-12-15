import Link from "next/link";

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
  current: "Nå",
  upcoming: "Kommer",
  overdue: "Forfalt",
};

/* Symbol per tilstand: farge alene skiller ikke «levert» fra «forfalt». */
const flagStateIcons: Readonly<Record<TrackState, string>> = {
  done: "✓",
  pending_review: "◐",
  revision_required: "↺",
  failed: "!",
  current: "→",
  upcoming: "○",
  overdue: "⚠",
};

const flagKindLabels: Readonly<Record<TrackFlag["kind"], string>> = {
  deadline: "Frist",
  practice: "Praksis",
  milestone: "Milepæl",
};

function NodeIcon({ node }: { node: TrackNode }) {
  if (node.state === "done") {
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20">
        <path d="M5 10.5 8.5 14 15 6.5" />
      </svg>
    );
  }

  if (node.kind === "goal") {
    // Målstrek, ikke en pokal: løpet ender i en linje du krysser.
    return (
      <svg aria-hidden="true" viewBox="0 0 20 20">
        <path d="M6 3v14M6 4.5h9l-2 3 2 3H6" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="3.5" />
    </svg>
  );
}

function Flag({ flag }: { flag: TrackFlag }) {
  return (
    <Link
      className={styles.flag}
      data-kind={flag.kind}
      data-state={flag.state}
      href={flag.href}
    >
      <span aria-hidden="true" className={styles.flagMark} />
      <span aria-hidden="true" className={styles.flagIcon}>
        {flagStateIcons[flag.state]}
      </span>
      <span className={styles.flagBody}>
        <span className={styles.flagDate}>{flag.dateLabel}</span>
        <strong>
          <span className="nivaa-sr-only">{flagKindLabels[flag.kind]}: </span>
          {flag.title}
        </strong>
        {flag.detail ? <small>{flag.detail}</small> : null}
        <small>{stateLabels[flag.state]}</small>
      </span>
    </Link>
  );
}

/**
 * Hele studieløpet som én tidslinje. Horisontal på desktop; under 48rem
 * legger CSS-en den om til en vertikal liste — en horisontal tidslinje på
 * mobil blir enten uleselig eller en scrollfelle.
 */
export function StudyTrack({
  headingId,
  track,
}: Readonly<{ headingId: string; track: StudyTrackView }>) {
  const flagsBefore = track.flags.filter((flag) => flag.afterNodeIndex === -1);

  return (
    <div className={styles.track}>
      <p className={styles.today}>
        <span className={styles.todayDot} aria-hidden="true" />I dag er det{" "}
        {track.todayLabel}.
        {track.nextLabel ? (
          <>
            {" "}
            <strong>Neste: {track.nextLabel}</strong>
          </>
        ) : null}
      </p>

      {/* Tidslinjen scroller horisontalt på desktop. Uten tabIndex kan en
          tastaturbruker ikke scrolle den i det hele tatt, og uten navn
          annonseres den navnløst når hen kommer dit. */}
      <div
        aria-label="Studieløpet, tidslinje"
        className={styles.scroller}
        role="region"
        tabIndex={0}
      >
        <ol aria-labelledby={headingId} className={styles.rail}>
          {flagsBefore.length > 0 ? (
            <li className={styles.column} data-lead="true">
              <span aria-hidden="true" className={styles.railLine} />
              <ul className={styles.flags}>
                {flagsBefore.map((flag) => (
                  <li key={flag.id}>
                    <Flag flag={flag} />
                  </li>
                ))}
              </ul>
            </li>
          ) : null}

          {track.nodes.map((node, index) => {
            const flags = track.flags.filter(
              (flag) => flag.afterNodeIndex === index,
            );

            return (
              <li className={styles.column} key={node.id}>
                <span aria-hidden="true" className={styles.railLine} />
                <Link
                  aria-current={node.state === "current" ? "step" : undefined}
                  className={styles.node}
                  data-kind={node.kind}
                  data-state={node.state}
                  href={node.href}
                >
                  <span className={styles.nodeDate}>{node.dateLabel}</span>
                  <span className={styles.nodeMark}>
                    <NodeIcon node={node} />
                  </span>
                  <span className={styles.nodeBody}>
                    <strong>{node.title}</strong>
                    {node.subtitle ? <small>{node.subtitle}</small> : null}
                    <small className={styles.nodeState}>
                      {node.state === "current" ? (
                        <span className="nivaa-sr-only">Du er her. </span>
                      ) : null}
                      {stateLabels[node.state]}
                    </small>
                  </span>
                </Link>

                {flags.length > 0 ? (
                  <ul className={styles.flags}>
                    {flags.map((flag) => (
                      <li key={flag.id}>
                        <Flag flag={flag} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      {track.undated.length > 0 ? (
        <div className={styles.undated}>
          <h3 className="nivaa-eyebrow">Krav uten frist</h3>
          <ul>
            {track.undated.map((flag) => (
              <li key={flag.id}>
                <Flag flag={flag} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
