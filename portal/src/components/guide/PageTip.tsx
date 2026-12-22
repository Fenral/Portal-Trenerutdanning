"use client";

import { useId, useSyncExternalStore } from "react";

import styles from "./PageTip.module.css";
import {
  pageTipStorageKey,
  studentPageTipFor,
} from "@/features/guide/page-tips";

const TIPS_EVENT = "trenerportal:sidetips";
const dismissedThisVisit = new Set<string>();

function subscribeToTips(onChange: () => void) {
  window.addEventListener(TIPS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(TIPS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readSeen(key: string): boolean {
  if (dismissedThisVisit.has(key)) return true;
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

/**
 * Et kort tips øverst på en deltakerside første gang den åpnes: én linje,
 * forklaringen ett klikk inn. Lukkes med krysset og huskes per bruker og side i nettleseren.
 */
export function StudentPageTip({
  enabled = true,
  pathname,
  userKey,
}: Readonly<{
  /** Av i automatiske tester, som for velkomstguiden. */
  enabled?: boolean;
  pathname: string;
  userKey: string;
}>) {
  const titleId = useId();
  const tip = enabled ? studentPageTipFor(pathname) : undefined;
  const storageKey = tip ? pageTipStorageKey(userKey, tip.path) : null;
  // localStorage finnes ikke på serveren: der regnes tipset som sett, så det
  // ikke blinker for den som allerede har lukket det.
  const seen = useSyncExternalStore(
    subscribeToTips,
    () => (storageKey ? readSeen(storageKey) : true),
    () => true,
  );

  if (!tip || !storageKey || seen) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // Blokkert lagring: tipset lukkes likevel for denne visningen.
      dismissedThisVisit.add(storageKey);
    }
    window.dispatchEvent(new Event(TIPS_EVENT));
  };

  return (
    <aside aria-labelledby={titleId} className={styles.tip}>
      <details className={styles.text}>
        <summary>
          <span className={styles.title} id={titleId}>
            {tip.title}
          </span>
        </summary>
        <p className={styles.body}>{tip.body}</p>
      </details>
      <button
        aria-label="Lukk tipset"
        className={styles.close}
        onClick={dismiss}
        type="button"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16">
          <path d="m4 4 8 8M12 4l-8 8" />
        </svg>
      </button>
    </aside>
  );
}
