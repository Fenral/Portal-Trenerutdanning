import Link from "next/link";
import type { CSSProperties } from "react";

import { CheckIcon } from "@/features/learning/icons";
import { svarProps } from "@/features/studieplan/answers";

import type { DiplomaProgress as DiplomaProgressView } from "./diploma-progress";
import styles from "./DiplomaProgress.module.css";

/** Seglet: 14 tagger. Stiplet ring til diplomet er utstedt. */
const SEAL_POINTS = Array.from({ length: 28 }, (_, index) => {
  const radius = index % 2 === 0 ? 26 : 22.5;
  const angle = (index * Math.PI) / 14;
  return `${(27 + radius * Math.cos(angle)).toFixed(1)},${(27 + radius * Math.sin(angle)).toFixed(1)}`;
}).join(" ");

/**
 * Læringsløpet som fylles ut mot diplomet: ett krav per rad, ett steg per
 * rute. Praksis er timer og vises som én stolpe med prosent. Raden er
 * lenken til siden der kravet gjøres.
 */
export function DiplomaProgress({
  displayName,
  progress,
}: Readonly<{
  displayName: string;
  progress: DiplomaProgressView;
}>) {
  let order = 0;
  return (
    <section
      aria-labelledby="diploma-title"
      className={styles.paper}
      data-complete={progress.complete || undefined}
    >
      <div className={styles.sheet}>
        <header className={styles.head}>
          <div>
            <h2 id="diploma-title">Læringsløp</h2>
            {/* Nivået står i kursvalget i menyen; her holder navnet. */}
            <p>{displayName}</p>
          </div>
          <svg aria-hidden="true" className={styles.seal} viewBox="0 0 54 54">
            {progress.complete ? (
              <>
                <polygon points={SEAL_POINTS} />
                <path d="M16 28 L24 36 L39 19" />
              </>
            ) : (
              <circle cx="27" cy="27" r="25" />
            )}
          </svg>
        </header>
        <ul className={styles.rows} role="list">
          {progress.rows.map((row) => (
            <li key={row.id}>
              <Link className={styles.row} href={row.href}>
                <span className={styles.text}>
                  <strong>{row.label}</strong>
                  <span>
                    {row.prefix}
                    {row.answerKey ? (
                      <span {...svarProps(row.answerKey, { done: row.done })}>
                        {row.value}
                      </span>
                    ) : (
                      row.value
                    )}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={styles.tiles}
                  data-bar={row.id === "practice" || undefined}
                >
                  {row.tiles.map((fill, index) => (
                    <span
                      className={styles.tile}
                      data-done={fill === 1 || undefined}
                      key={index}
                    >
                      {fill > 0 ? (
                        <span
                          className={styles.fill}
                          style={
                            {
                              "--fill": `${Math.round(fill * 100)}%`,
                              "--order": order++,
                            } as CSSProperties
                          }
                        />
                      ) : null}
                      {fill === 1 ? (
                        <CheckIcon className={styles.check} />
                      ) : null}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
