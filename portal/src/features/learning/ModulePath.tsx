"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import styles from "./PensumThemes.module.css";

export type ModuleStep = Readonly<{
  id: string;
  title: string;
  done: boolean;
  /** Det første som gjenstår i hele pensumet. */
  next: boolean;
  /** «Låst» eller lignende; haken sier resten. */
  note: string | null;
  pane: ReactNode;
}>;

/**
 * Modulene i ett tema, annenhver side av en loddrett linje (Sivert
 * 29.12.2026). Et trykk på en sirkel viser kapitlene og knappene under linja.
 */
export function ModulePath({
  label,
  steps,
}: Readonly<{ label: string; steps: readonly ModuleStep[] }>) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const paneId = useId();
  const pane = useRef<HTMLDivElement>(null);
  const selected = steps.find((step) => step.id === selectedId) ?? null;

  useEffect(() => {
    // Feltet ligger under linja og kan være utenfor skjermen på mobil.
    if (selectedId) pane.current?.scrollIntoView?.({ block: "nearest" });
  }, [selectedId]);

  return (
    <>
      <ol aria-label={label} className={styles.way}>
        {steps.map((step, index) => (
          <li
            data-state={step.done ? "done" : step.next ? "next" : "todo"}
            key={step.id}
          >
            <button
              aria-controls={paneId}
              aria-expanded={step.id === selectedId}
              onClick={() =>
                setSelectedId(step.id === selectedId ? null : step.id)
              }
              type="button"
            >
              <span aria-hidden="true" className={styles.number}>
                {index + 1}
              </span>
              <span>
                {step.title}
                <span className="nivaa-sr-only">
                  , {step.done ? "fullført" : "ikke fullført"}
                </span>
                {step.note ? <small>{step.note}</small> : null}
              </span>
            </button>
            <span aria-hidden="true" className={styles.line} />
          </li>
        ))}
      </ol>
      <div className={styles.paneSlot} id={paneId} ref={pane}>
        {selected?.pane}
      </div>
    </>
  );
}
