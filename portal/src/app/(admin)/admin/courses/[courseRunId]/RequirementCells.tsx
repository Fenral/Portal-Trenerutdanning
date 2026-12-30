import Link from "next/link";
import type { CSSProperties } from "react";

import type {
  RequirementCell,
  RequirementColumn,
  RequirementRow,
} from "@/features/courses/requirement-progress";
import { CheckIcon } from "@/features/learning/icons";
import { svarProps, type AnswerKey } from "@/features/studieplan/answers";

import styles from "./RequirementCells.module.css";

/**
 * Ett felt per krav: tallet og én rute per samling, pensumtema og eksamen.
 * Praksis er timer og har én stolpe. Boksen som viser hva hver rute er, kommer
 * når man peker. Feltet er samme lenke som raden.
 */
export function RequirementCells({
  columns,
  href,
  row,
}: Readonly<{
  columns: readonly RequirementColumn[];
  href: string;
  row: RequirementRow;
}>) {
  return columns.map((column) => {
    const cell = row.cells.get(column.id);
    return (
      <div className={styles.cell} key={column.id}>
        <dt>{column.label}</dt>
        <dd>
          {cell ? (
            <>
              <span className="nivaa-sr-only">{describe(cell)}</span>
              <Figure
                answerKey={ANSWER_KEY[column.id]}
                bar={column.id === "practice"}
                cell={cell}
                href={href}
              />
            </>
          ) : (
            "–"
          )}
        </dd>
      </div>
    );
  });
}

function describe(cell: RequirementCell): string {
  const parts = cell.parts.map(({ note, title }) => `${title}: ${note}`);
  return `${cell.value}${cell.done ? ", fullført" : ""}. ${parts.join(", ")}`;
}

const ANSWER_KEY: Readonly<Record<RequirementColumn["id"], AnswerKey>> = {
  attendance: "oppmote",
  pensum: "pensum",
  practice: "praksis",
  exams: "eksamen",
};

function Figure({
  answerKey,
  bar,
  cell,
  href,
}: Readonly<{
  answerKey: AnswerKey;
  bar: boolean;
  cell: RequirementCell;
  href: string;
}>) {
  return (
    <Link
      aria-hidden="true"
      className={styles.figure}
      data-click-cell
      data-done={cell.done || undefined}
      href={href}
      prefetch={false}
      tabIndex={-1}
    >
      <span className={styles.value}>
        <span {...svarProps(answerKey, { done: cell.done })}>{cell.value}</span>
        {cell.done ? <CheckIcon className={styles.check} /> : null}
      </span>
      <span className={styles.tiles} data-bar={bar || undefined}>
        {cell.parts.map((part, index) => (
          <span
            className={styles.tile}
            data-missed={part.missed || undefined}
            key={index}
            style={{ "--fill": `${part.fill * 100}%` } as CSSProperties}
          />
        ))}
      </span>
      <span className={styles.detail}>
        {cell.parts.map((part, index) => (
          <span data-missed={part.missed || undefined} key={index}>
            <span>{part.title}</span>
            <strong>{part.note}</strong>
          </span>
        ))}
      </span>
    </Link>
  );
}
