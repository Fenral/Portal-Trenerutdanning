"use client";

import { useState } from "react";

import { saveCourseLocationAction } from "./actions";
import styles from "./page.module.css";

const NOMINATIM = "https://nominatim.openstreetmap.org/search";

function formatCoordinate(value: number | null): string {
  return value === null ? "" : value.toFixed(5);
}

/**
 * Adresse og koordinater for ett kurssted. «Finn på kart» slår opp adressen
 * i OpenStreetMap (Nominatim) fra nettleseren og fyller inn koordinatene;
 * admin kan også lime inn koordinater selv, f.eks. fra Google Maps.
 */
export function LocationEditor({
  courseRunId,
  name,
  address,
  lat,
  lng,
}: Readonly<{
  courseRunId: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
}>) {
  const [addressValue, setAddressValue] = useState(address ?? "");
  const [latValue, setLatValue] = useState(formatCoordinate(lat));
  const [lngValue, setLngValue] = useState(formatCoordinate(lng));
  const [lookup, setLookup] = useState<
    | { state: "idle" }
    | { state: "loading" }
    | { state: "found"; label: string }
    | { state: "missing" }
  >({ state: "idle" });

  async function findCoordinates() {
    const query = addressValue.trim() || name;
    if (!query) return;
    setLookup({ state: "loading" });
    try {
      const response = await fetch(
        `${NOMINATIM}?format=jsonv2&limit=1&countrycodes=no&q=${encodeURIComponent(query)}`,
        { referrerPolicy: "strict-origin-when-cross-origin" },
      );
      const results = (await response.json()) as {
        lat: string;
        lon: string;
        display_name: string;
      }[];
      const first = results[0];
      if (!response.ok || !first) {
        setLookup({ state: "missing" });
        return;
      }
      setLatValue(Number(first.lat).toFixed(5));
      setLngValue(Number(first.lon).toFixed(5));
      setLookup({ state: "found", label: first.display_name });
    } catch {
      setLookup({ state: "missing" });
    }
  }

  return (
    <form action={saveCourseLocationAction} className={styles.editor}>
      <input name="courseRunId" type="hidden" value={courseRunId} />
      <label className={styles.addressField}>
        Adresse
        <input
          autoComplete="off"
          maxLength={200}
          name="address"
          onChange={(event) => setAddressValue(event.target.value)}
          placeholder="Gate 1, 0000 Sted"
          value={addressValue}
        />
      </label>
      <label>
        Breddegrad
        <input
          inputMode="decimal"
          name="lat"
          onChange={(event) => setLatValue(event.target.value)}
          placeholder="59.91"
          value={latValue}
        />
      </label>
      <label>
        Lengdegrad
        <input
          inputMode="decimal"
          name="lng"
          onChange={(event) => setLngValue(event.target.value)}
          placeholder="10.75"
          value={lngValue}
        />
      </label>
      <div className={styles.editorActions}>
        <button
          className="nivaa-button nivaa-button--secondary"
          disabled={lookup.state === "loading"}
          onClick={() => void findCoordinates()}
          type="button"
        >
          {lookup.state === "loading" ? "Søker …" : "Finn på kart"}
        </button>
        <button className="nivaa-button nivaa-button--primary" type="submit">
          Lagre
        </button>
      </div>
      <p aria-live="polite" className={styles.lookupResult}>
        {lookup.state === "found"
          ? `Funnet: ${lookup.label}. Sjekk at det stemmer, og lagre.`
          : lookup.state === "missing"
            ? "Fant ikke adressen. Prøv med postnummer og sted, eller lim inn koordinater."
            : null}
      </p>
    </form>
  );
}
