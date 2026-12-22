"use client";

import { useEffect } from "react";

/**
 * Lenker til et krav eller til «Før økt» (#krav-…, #ny-okt) skal vise
 * innholdet, også når det ligger i en lukket <details>.
 */
export function OpenOnHash() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      const details =
        target instanceof HTMLDetailsElement
          ? target
          : target?.querySelector("details");
      if (!details) return;
      details.open = true;
      target?.scrollIntoView();
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
