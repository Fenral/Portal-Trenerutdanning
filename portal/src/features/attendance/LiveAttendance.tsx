"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import type { AttendanceSnapshot } from "./live-status";

/** Målet er at deltakeren ser oppmøtet innen fem sekunder. */
const LIVE_INTERVAL_MS = 3_000;
/** Utenom samling holder det å se etter av og til. */
const IDLE_INTERVAL_MS = 60_000;

/**
 * Henter siden på nytt når kurslæreren har ført oppmøte, uten at deltakeren
 * må laste den selv. Spør bare mens siden er synlig.
 */
export function LiveAttendance() {
  const router = useRouter();

  useEffect(() => {
    let version: string | null = null;
    let timer: number | undefined;
    let stopped = false;
    let checking = false;

    async function check() {
      if (checking) return;
      checking = true;
      window.clearTimeout(timer);
      let live = false;
      try {
        const response = await fetch("/student/oppmote-status");
        if (response.ok) {
          const snapshot = (await response.json()) as AttendanceSnapshot;
          live = snapshot.live;
          if (!stopped && version !== null && version !== snapshot.version) {
            router.refresh();
          }
          version = snapshot.version;
        }
      } catch {
        // Uten nett prøver vi igjen ved neste runde.
      }
      checking = false;
      if (!stopped && document.visibilityState === "visible") {
        timer = window.setTimeout(
          check,
          live ? LIVE_INTERVAL_MS : IDLE_INTERVAL_MS,
        );
      }
    }

    function onVisibility() {
      if (document.visibilityState === "visible") void check();
      else window.clearTimeout(timer);
    }

    void check();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);

  return null;
}
