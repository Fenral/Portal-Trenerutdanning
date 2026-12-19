"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import styles from "./PortalGuide.module.css";
import {
  GUIDE_CONTENT,
  GUIDE_START_EVENT,
  guideStorageKey,
  type GuideRole,
  type GuideStep,
} from "@/features/guide/steps";

type Phase = "closed" | "welcome" | "tour";

type Rect = Readonly<{
  top: number;
  left: number;
  width: number;
  height: number;
}>;

/** Luft rundt elementet som framheves, og avstand fra kortet til det. */
const SPOTLIGHT_PADDING = 6;
const CARD_GAP = 14;
const VIEWPORT_MARGIN = 12;
/** Under denne bredden ligger kortet som et ark nederst på skjermen. */
const SHEET_BREAKPOINT = 768;

function findTarget(target: string): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(
    `[data-guide="${CSS.escape(target)}"]`,
  );
  for (const element of candidates) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
}

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Privat modus eller blokkert lagring: tilby guiden, men husk ingenting.
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Se readStored.
  }
}

type Placement = Readonly<{
  top: number;
  left: number;
  /** Mobil: kortet er et ark øverst eller nederst i stedet for en boble. */
  sheet: false | "top" | "bottom";
}>;

function placeCard(
  target: Rect | null,
  card: { width: number; height: number },
): Placement {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  if (viewportWidth < SHEET_BREAKPOINT) {
    // Arket legger seg nederst, med mindre målet står der selv — som
    // fanelinjen på mobil. Da flyttes arket til toppen så målet synes.
    const targetBelowMiddle =
      target !== null && target.top + target.height / 2 > viewportHeight / 2;
    return {
      top: 0,
      left: 0,
      sheet: targetBelowMiddle ? "top" : "bottom",
    };
  }
  if (!target) {
    return {
      top: Math.max(VIEWPORT_MARGIN, (viewportHeight - card.height) / 2),
      left: Math.max(VIEWPORT_MARGIN, (viewportWidth - card.width) / 2),
      sheet: false,
    };
  }

  const clampTop = (top: number) =>
    Math.min(
      Math.max(VIEWPORT_MARGIN, top),
      viewportHeight - card.height - VIEWPORT_MARGIN,
    );
  const clampLeft = (left: number) =>
    Math.min(
      Math.max(VIEWPORT_MARGIN, left),
      viewportWidth - card.width - VIEWPORT_MARGIN,
    );

  // Menyen står til venstre, så til høyre for målet er førstevalget.
  const right = target.left + target.width + CARD_GAP;
  if (right + card.width <= viewportWidth - VIEWPORT_MARGIN) {
    return {
      top: clampTop(target.top + target.height / 2 - card.height / 2),
      left: right,
      sheet: false,
    };
  }

  // Ellers under (f.eks. Rundtur-knappen øverst til høyre), så over.
  const below = target.top + target.height + CARD_GAP;
  const top =
    below + card.height <= viewportHeight - VIEWPORT_MARGIN
      ? below
      : target.top - CARD_GAP - card.height;
  return {
    top: clampTop(top),
    left: clampLeft(target.left + target.width - card.width),
    sheet: false,
  };
}

/**
 * Velkomstguiden: et tilbud om en kort rundtur første gang en bruker kommer
 * inn i portalen med en rolle, og en «Rundtur»-knapp som åpner den igjen.
 *
 * Bygget på <dialog> med showModal(): fokus holdes i kortet, Esc lukker, og
 * fokus går tilbake dit det var. Steg som mangler mål hoppes over.
 */
export function PortalGuide({
  autoStart = true,
  role,
  userKey,
}: Readonly<{
  /** Av i automatiske tester, så tilbudet ikke legger seg over sidene. */
  autoStart?: boolean;
  role: GuideRole;
  /** Stabil nøkkel for brukeren, slik at hver bruker får sitt eget tilbud. */
  userKey: string;
}>) {
  const content = GUIDE_CONTENT[role];
  const storageKey = guideStorageKey(role, userKey);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const bodyId = useId();

  const [phase, setPhase] = useState<Phase>("closed");
  const [steps, setSteps] = useState<readonly GuideStep[]>([]);
  const [index, setIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [position, setPosition] = useState<Placement | null>(null);

  const step = phase === "tour" ? steps[index] : undefined;

  // Første besøk: tilby rundturen. Venter til siden er tegnet ferdig.
  useEffect(() => {
    if (!autoStart || readStored(storageKey)) return;
    const timer = window.setTimeout(() => setPhase("welcome"), 400);
    return () => window.clearTimeout(timer);
  }, [autoStart, storageKey]);

  // Layout-effekt, og før målingen under: kortet må være åpent for å kunne
  // måles når plasseringen regnes ut.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (phase === "closed") {
      if (dialog.open) dialog.close();
    } else if (!dialog.open) {
      dialog.showModal();
    }
  }, [phase]);

  // Fokus på hovedknappen (Vis meg rundt / Neste / Ferdig) hver gang kortet
  // skifter innhold. autoFocus virker ikke her: knappen monteres før
  // dialogen åpnes.
  useEffect(() => {
    if (phase === "closed") return;
    dialogRef.current
      ?.querySelector<HTMLButtonElement>("[data-guide-primary]")
      ?.focus();
  }, [phase, index]);

  const finish = useCallback(
    (outcome: "fullfort" | "hoppet-over") => {
      writeStored(storageKey, outcome);
      setPhase("closed");
      setIndex(0);
      setTargetRect(null);
      // Fokus tilbake til knappen som åpner guiden igjen, slik at brukeren
      // vet hvor den finnes.
      window.requestAnimationFrame(() => launcherRef.current?.focus());
    },
    [storageKey],
  );

  const startTour = useCallback(() => {
    const available = content.steps.filter((candidate) =>
      Boolean(findTarget(candidate.target)),
    );
    if (available.length === 0) {
      finish("fullfort");
      return;
    }
    setSteps(available);
    setIndex(0);
    setPhase("tour");
  }, [content.steps, finish]);

  // Hjelpesiden kan starte rundturen («Start rundturen»).
  useEffect(() => {
    window.addEventListener(GUIDE_START_EVENT, startTour);
    return () => window.removeEventListener(GUIDE_START_EVENT, startTour);
  }, [startTour]);

  // Mål og plassering for steget som vises. Følger med ved scroll og resize.
  useLayoutEffect(() => {
    if (phase === "closed") return;

    const element = step ? findTarget(step.target) : null;
    if (element) {
      element.scrollIntoView({ block: "nearest", inline: "center" });
    }

    const measure = () => {
      const rect = element?.getBoundingClientRect() ?? null;
      const next = rect
        ? {
            top: rect.top - SPOTLIGHT_PADDING,
            left: rect.left - SPOTLIGHT_PADDING,
            width: rect.width + SPOTLIGHT_PADDING * 2,
            height: rect.height + SPOTLIGHT_PADDING * 2,
          }
        : null;
      setTargetRect(next);
      const card = cardRef.current?.getBoundingClientRect();
      setPosition(
        placeCard(next, {
          width: card?.width ?? 360,
          height: card?.height ?? 220,
        }),
      );
    };

    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [phase, step]);

  const isLast = index === steps.length - 1;
  const goNext = () => (isLast ? finish("fullfort") : setIndex(index + 1));
  const goBack = () => setIndex(Math.max(0, index - 1));

  return (
    <>
      <button
        className={styles.launcher}
        data-guide="rundtur"
        onClick={startTour}
        ref={launcherRef}
        type="button"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.8 9a2.4 2.4 0 1 1 3.6 2.1c-.9.5-1.4 1-1.4 2.1M12 17h.01" />
        </svg>
        <span>Rundtur</span>
      </button>

      <dialog
        aria-describedby={bodyId}
        aria-labelledby={headingId}
        className={styles.dialog}
        onCancel={(event) => {
          // Esc: lukk og husk det. Ingen ny invitasjon neste gang.
          event.preventDefault();
          finish("hoppet-over");
        }}
        onKeyDown={(event) => {
          if (phase !== "tour") return;
          if (event.key === "ArrowRight") goNext();
          if (event.key === "ArrowLeft") goBack();
        }}
        ref={dialogRef}
      >
        {phase === "tour" && targetRect ? (
          <div
            aria-hidden="true"
            className={styles.spotlight}
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
            }}
          />
        ) : (
          <div aria-hidden="true" className={styles.scrim} />
        )}

        {phase === "welcome" ? (
          <div
            className={styles.card}
            data-sheet={position?.sheet || undefined}
            data-welcome=""
            ref={cardRef}
            style={
              position && !position.sheet
                ? { top: position.top, left: position.left }
                : undefined
            }
          >
            <h2 className={styles.title} id={headingId}>
              {content.welcomeTitle}
            </h2>
            <p className={styles.body} id={bodyId}>
              {content.welcomeBody}
            </p>
            <div className={styles.actions}>
              <button
                className="nivaa-button nivaa-button--quiet"
                onClick={() => finish("hoppet-over")}
                type="button"
              >
                Ikke nå
              </button>
              <button
                data-guide-primary=""
                className="nivaa-button nivaa-button--primary"
                onClick={startTour}
                type="button"
              >
                Vis meg rundt
              </button>
            </div>
            <p className={styles.hint}>
              Du finner rundturen igjen under «Rundtur» øverst på siden.
            </p>
          </div>
        ) : null}

        {step ? (
          <div
            className={styles.card}
            data-sheet={position?.sheet || undefined}
            ref={cardRef}
            style={
              position && !position.sheet
                ? { top: position.top, left: position.left }
                : undefined
            }
          >
            <div className={styles.header}>
              <p className={styles.progress}>
                Steg {index + 1} av {steps.length}
              </p>
              <button
                aria-label="Avslutt rundturen"
                className={styles.close}
                onClick={() => finish("hoppet-over")}
                type="button"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div aria-live="polite">
              <h2 className={styles.title} id={headingId}>
                {step.title}
              </h2>
              <p className={styles.body} id={bodyId}>
                {step.body}
              </p>
            </div>
            <div aria-hidden="true" className={styles.dots}>
              {steps.map((candidate, dotIndex) => (
                <span
                  data-active={dotIndex === index || undefined}
                  data-done={dotIndex < index || undefined}
                  key={candidate.target}
                />
              ))}
            </div>
            <div className={styles.actions}>
              {index > 0 ? (
                <button
                  className="nivaa-button nivaa-button--quiet"
                  onClick={goBack}
                  type="button"
                >
                  Tilbake
                </button>
              ) : (
                <button
                  className="nivaa-button nivaa-button--quiet"
                  onClick={() => finish("hoppet-over")}
                  type="button"
                >
                  Hopp over
                </button>
              )}
              <button
                data-guide-primary=""
                className="nivaa-button nivaa-button--primary"
                onClick={goNext}
                type="button"
              >
                {isLast ? "Ferdig" : "Neste"}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
