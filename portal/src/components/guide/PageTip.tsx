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
 * Et kort tips øverst på en deltakerside første gang den åpnes. Lukkes med
 * «Skjønner» og huskes per bruker og side i nettleseren.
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
      <svg aria-hidden="true" className={styles.icon} viewBox="0 0 24 24">
        <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z" />
      </svg>
      <div className={styles.text}>
        <h2 className={styles.title} id={titleId}>
          {tip.title}
        </h2>
        <p className={styles.body}>{tip.body}</p>
      </div>
      <button
        className="nivaa-button nivaa-button--secondary"
        onClick={dismiss}
        type="button"
      >
        Skjønner
      </button>
    </aside>
  );
}
