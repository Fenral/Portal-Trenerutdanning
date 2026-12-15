"use client";

import { useEffect } from "react";

/**
 * Fjerner en engangsnotis fra URL-en etter at den er vist.
 *
 * Bekreftelser sendes hit som query-parameter fordi server-handlinger
 * redirecter etter skriving. Uten dette blir parameteren stående, og en
 * refresh — eller en delt lenke — viser «Rollen er tildelt» på nytt for noe
 * som skjedde for en time siden. Meldingen skal beskrive noe som nettopp
 * hendte, ellers lyver den.
 *
 * Selve elementet står igjen i DOM-en; det er bare adressen som ryddes. Da
 * rekker skjermleseren å lese live-regionen, og brukeren mister ikke
 * meldingen hen nettopp fikk.
 */
export function ConsumeNotice({ param = "notice" }: { param?: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(param)) return;

    url.searchParams.delete(param);
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [param]);

  return null;
}
