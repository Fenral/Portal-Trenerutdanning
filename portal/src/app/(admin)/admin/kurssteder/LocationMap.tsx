"use client";

import "leaflet/dist/leaflet.css";

import type * as Leaflet from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";

import type {
  ClubGroup,
  CourseLocation,
} from "@/features/locations/load-location-map";
import {
  DEFAULT_OVERNIGHT_MINUTES,
  OVERNIGHT_OPTIONS_MINUTES,
  estimateTravel,
  formatDuration,
  formatKm,
  formatThreshold,
  needsOvernight,
  type TravelEstimate,
} from "@/features/locations/travel";

import styles from "./page.module.css";

type LevelFilter = "alle" | CourseLocation["level"];

type Route = TravelEstimate & {
  /** [lat, lng]-punkter langs veien. Tom ved anslag (rett linje). */
  path: [number, number][];
};

const NORWAY_BOUNDS: [[number, number], [number, number]] = [
  [57.8, 4.5],
  [71.2, 31.1],
];

const OSRM = "https://router.project-osrm.org/route/v1/driving";
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/* Ruter hentes én gang per side og deles mellom valg. */
const routeCache = new Map<string, Route | "failed">();

function routeKey(club: ClubGroup, course: CourseLocation): string {
  return `${club.lat},${club.lng}->${course.lat},${course.lng}`;
}

function hasPoint<T extends { lat: number | null; lng: number | null }>(
  value: T,
): value is T & { lat: number; lng: number } {
  return value.lat !== null && value.lng !== null;
}

async function fetchRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): Promise<Route | null> {
  try {
    const response = await fetch(
      `${OSRM}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`,
      { referrerPolicy: "strict-origin-when-cross-origin" },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as {
      routes?: {
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
      }[];
    };
    const route = body.routes?.[0];
    if (!route) return null;
    return {
      km: route.distance / 1000,
      minutes: route.duration / 60,
      source: "route",
      path: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    };
  } catch {
    return null;
  }
}

function cssVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

function travelFor(club: ClubGroup, course: CourseLocation): Route | null {
  if (!hasPoint(club) || !hasPoint(course)) return null;
  const cached = routeCache.get(routeKey(club, course));
  if (cached && cached !== "failed") return cached;
  return { ...estimateTravel(club, course), path: [] };
}

function routeStatusFor(
  course: CourseLocation | null,
): "idle" | "loading" | "done" | "estimate" {
  if (!course || !hasPoint(course)) return "idle";
  const entries = course.clubs
    .filter(hasPoint)
    .map((club) => routeCache.get(routeKey(club, course)));
  if (entries.length === 0) return "idle";
  if (entries.some((entry) => entry === undefined)) return "loading";
  return entries.some((entry) => entry === "failed") ? "estimate" : "done";
}

type CourseSummary = Readonly<{
  overnight: number;
  dayTrip: number;
  unknown: number;
  totalKmRoundTrip: number;
}>;

function summarize(
  course: CourseLocation,
  thresholdMinutes: number,
): CourseSummary {
  let overnight = 0;
  let dayTrip = 0;
  let unknown = course.unknownClubCount;
  let totalKmRoundTrip = 0;
  for (const club of course.clubs) {
    const travel = travelFor(club, course);
    if (!travel) {
      unknown += club.count;
      continue;
    }
    totalKmRoundTrip += travel.km * 2 * club.count;
    if (needsOvernight(travel, thresholdMinutes)) overnight += club.count;
    else dayTrip += club.count;
  }
  return { overnight, dayTrip, unknown, totalKmRoundTrip };
}

const levelLabels: Record<LevelFilter, string> = {
  alle: "Alle",
  T1: "Trener 1",
  T2: "Trener 2",
  T3: "Trener 3",
};

export function LocationMap({
  courses,
  initialSelectedId,
}: Readonly<{
  courses: CourseLocation[];
  initialSelectedId: string | null;
}>) {
  const [level, setLevel] = useState<LevelFilter>("alle");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId,
  );
  const [threshold, setThreshold] = useState<number>(DEFAULT_OVERNIGHT_MINUTES);
  /* Teller som tvinger ny tegning når en rute kommer inn i hurtigbufferen. */
  const [routeVersion, setRouteVersion] = useState(0);

  const mapElement = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const courseLayerRef = useRef<Leaflet.LayerGroup | null>(null);
  const routeLayerRef = useRef<Leaflet.LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const visibleCourses = useMemo(
    () =>
      courses.filter((course) => level === "alle" || course.level === level),
    [courses, level],
  );
  const selected =
    visibleCourses.find((course) => course.id === selectedId) ?? null;

  /* Kartet lages én gang. Leaflet bruker window, så det lastes i nettleseren. */
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !mapElement.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(mapElement.current, {
        scrollWheelZoom: false,
        zoomSnap: 0.25,
      });
      L.tileLayer(TILE_URL, {
        maxZoom: 18,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bidragsytere · ruter: <a href="https://project-osrm.org/">OSRM</a>',
        referrerPolicy: "strict-origin-when-cross-origin",
      }).addTo(map);
      map.fitBounds(NORWAY_BOUNDS);
      /* Rutene i en egen rute under kursstedene, så tallene alltid synes. */
      map.createPane("routes").style.zIndex = "390";
      courseLayerRef.current = L.layerGroup().addTo(map);
      routeLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setMapReady(true);
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  /* Kursstedene, med størrelse etter antall deltakere. */
  useEffect(() => {
    const L = leafletRef.current;
    const layer = courseLayerRef.current;
    if (!mapReady || !L || !layer) return;
    layer.clearLayers();

    const primary = cssVar("--nivaa-primary", "#002f5f");
    const muted = cssVar("--nivaa-text-muted", "#6b6b6b");
    const gold = cssVar("--nivaa-brand-gold", "#c9a227");

    for (const course of visibleCourses) {
      if (!hasPoint(course)) continue;
      const isSelected = course.id === selectedId;
      const radius = 7 + Math.sqrt(course.participantCount) * 4;
      const marker = L.circleMarker([course.lat, course.lng], {
        radius,
        color: isSelected ? gold : "#ffffff",
        weight: isSelected ? 4 : 2,
        fillColor: course.participantCount > 0 ? primary : muted,
        fillOpacity: 0.9,
      });
      marker.bindTooltip(
        `<strong>${String(course.participantCount)}</strong>`,
        {
          permanent: true,
          direction: "center",
          className: styles.countLabel,
        },
      );
      marker.bindPopup(
        () => {
          const box = document.createElement("div");
          const name = document.createElement("strong");
          name.textContent = course.locationName ?? course.title;
          const meta = document.createElement("div");
          meta.textContent = `${course.level} · ${String(course.participantCount)} deltakere`;
          const address = document.createElement("div");
          address.textContent = course.address ?? "";
          box.append(name, meta, address);
          return box;
        },
        { closeButton: false },
      );
      marker.on("click", () => setSelectedId(course.id));
      marker.on("mouseover", () => marker.openPopup());
      marker.on("mouseout", () => marker.closePopup());
      marker.addTo(layer);
    }

    if (!selectedId) {
      const points = visibleCourses.filter(hasPoint);
      if (points.length > 1) {
        mapRef.current?.fitBounds(
          L.latLngBounds(points.map((p) => [p.lat, p.lng])),
          { padding: [30, 30] },
        );
      }
    }
  }, [mapReady, visibleCourses, selectedId]);

  /* Hent ekte veiruter for valgt kurs, én om gangen (OSRM-demoserveren
     tåler ikke mange kall i slengen). */
  useEffect(() => {
    if (!selected || !hasPoint(selected)) return;
    const course = selected;
    const missing = course.clubs.filter(
      (club) => hasPoint(club) && !routeCache.has(routeKey(club, course)),
    );
    if (missing.length === 0) return;
    let cancelled = false;
    void (async () => {
      for (const club of missing) {
        if (cancelled || !hasPoint(club)) return;
        const route = await fetchRoute(club, course);
        routeCache.set(routeKey(club, course), route ?? "failed");
        if (!cancelled) setRouteVersion((value) => value + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected]);

  /* Reiseveier fra klubbene til valgt kurssted. */
  useEffect(() => {
    const L = leafletRef.current;
    const layer = routeLayerRef.current;
    if (!mapReady || !L || !layer) return;
    layer.clearLayers();
    if (!selected || !hasPoint(selected)) return;

    const course = selected;
    const warning = cssVar("--nivaa-brand-red", "#c8102e");
    const ok = cssVar("--nivaa-success", "#2f7d4f");
    const bounds = L.latLngBounds([[course.lat, course.lng]]);

    for (const club of course.clubs) {
      const travel = travelFor(club, course);
      if (!travel || !hasPoint(club)) continue;
      const overnight = needsOvernight(travel, threshold);
      const color = overnight ? warning : ok;
      const path: [number, number][] =
        travel.path.length > 1
          ? travel.path
          : [
              [club.lat, club.lng],
              [course.lat, course.lng],
            ];
      L.polyline(path, {
        color,
        weight: 2 + Math.min(club.count, 6),
        opacity: 0.75,
        pane: "routes",
        dashArray: travel.source === "route" ? undefined : "6 8",
      })
        .bindTooltip(
          `${club.clubName}: ${formatKm(travel.km)} · ${formatDuration(travel.minutes)}`,
        )
        .addTo(layer);
      L.circleMarker([club.lat, club.lng], {
        radius: 5 + Math.min(club.count, 6),
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
        pane: "routes",
      })
        .bindTooltip(`${club.clubName} · ${String(club.count)}`)
        .addTo(layer);
      bounds.extend([club.lat, club.lng]);
    }

    mapRef.current?.fitBounds(bounds.pad(0.15), { maxZoom: 10 });
    // routeVersion: tegn på nytt når en ny veirute er hentet.
  }, [mapReady, selected, threshold, routeVersion]);

  const totals = useMemo(() => {
    let participants = 0;
    let overnight = 0;
    let unknown = 0;
    for (const course of visibleCourses) {
      participants += course.participantCount;
      const summary = summarize(course, threshold);
      overnight += summary.overnight;
      unknown += hasPoint(course) ? summary.unknown : course.participantCount;
    }
    return { participants, overnight, unknown };
    // routeVersion: ekte ruter kan flytte noen over eller under grensen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleCourses, threshold, routeVersion]);

  const onMap = visibleCourses.filter(hasPoint).length;
  const selectedSummary = selected ? summarize(selected, threshold) : null;
  const routeStatus = routeStatusFor(selected);

  return (
    <section className={styles.mapSection} aria-label="Kart over kurssteder">
      <div className={styles.toolbar}>
        <div className={styles.segmented} role="group" aria-label="Nivå">
          {(Object.keys(levelLabels) as LevelFilter[]).map((key) => (
            <button
              aria-pressed={level === key}
              key={key}
              onClick={() => {
                setLevel(key);
                if (selected && key !== "alle" && selected.level !== key) {
                  setSelectedId(null);
                }
              }}
              type="button"
            >
              {levelLabels[key]}
            </button>
          ))}
        </div>
        <label className={styles.threshold}>
          Overnatting når kjøring én vei er over
          <select
            onChange={(event) => setThreshold(Number(event.target.value))}
            value={threshold}
          >
            {OVERNIGHT_OPTIONS_MINUTES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {formatThreshold(minutes)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <dl className={styles.figures}>
        <div>
          <dt>Kurssteder på kartet</dt>
          <dd>
            {onMap}
            <small> av {visibleCourses.length}</small>
          </dd>
        </div>
        <div>
          <dt>Deltakere</dt>
          <dd>{totals.participants}</dd>
        </div>
        <div data-tone="warning">
          <dt>Trenger trolig overnatting</dt>
          <dd>
            {totals.overnight}
            <small> over {formatThreshold(threshold)} én vei</small>
          </dd>
        </div>
        <div>
          <dt>Ukjent klubb eller sted</dt>
          <dd>{totals.unknown}</dd>
        </div>
      </dl>

      <div className={styles.mapGrid}>
        <div className={styles.mapFrame}>
          <div className={styles.map} ref={mapElement} />
          <p className={styles.legend}>
            <span data-dot="course" /> Kurssted, tallet er deltakere
            <span data-dot="ok" /> Under grensen
            <span data-dot="overnight" /> Over grensen
          </p>
        </div>

        <aside className={styles.panel}>
          {selected ? (
            <>
              <div className={styles.panelHead}>
                <div>
                  <p className={styles.kicker}>
                    {selected.level} · {selected.startYear}
                  </p>
                  <h2>{selected.locationName ?? selected.title}</h2>
                  <p className={styles.address}>
                    {selected.address ?? "Adresse mangler"}
                  </p>
                </div>
                <button
                  className={styles.linkButton}
                  onClick={() => setSelectedId(null)}
                  type="button"
                >
                  Alle steder
                </button>
              </div>

              {hasPoint(selected) && selectedSummary ? (
                <>
                  <dl className={styles.panelFigures}>
                    <div data-tone="warning">
                      <dt>Overnatting</dt>
                      <dd>{selectedSummary.overnight}</dd>
                    </div>
                    <div>
                      <dt>Dagstur</dt>
                      <dd>{selectedSummary.dayTrip}</dd>
                    </div>
                    <div>
                      <dt>Ukjent</dt>
                      <dd>{selectedSummary.unknown}</dd>
                    </div>
                    <div>
                      <dt>Km tur/retur</dt>
                      <dd>
                        {Math.round(
                          selectedSummary.totalKmRoundTrip,
                        ).toLocaleString("nb-NO")}
                      </dd>
                    </div>
                  </dl>
                  <p className={styles.routeStatus} aria-live="polite">
                    {routeStatus === "loading"
                      ? "Henter kjøreruter …"
                      : routeStatus === "estimate"
                        ? "Noen ruter er anslått (luftlinje × 1,3, 70 km/t)."
                        : routeStatus === "done"
                          ? "Kjørerute og tid fra OSRM, uten pauser."
                          : null}
                  </p>
                  {selected.clubs.length === 0 ? (
                    <p className={styles.empty}>
                      Ingen deltakere med kjent klubb ennå.
                    </p>
                  ) : (
                    <table className={styles.travelTable}>
                      <thead>
                        <tr>
                          <th scope="col">Klubb</th>
                          <th scope="col">Delt.</th>
                          <th scope="col">Én vei</th>
                          <th scope="col">
                            <span className="nivaa-sr-only">Overnatting</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.clubs.map((club) => {
                          const travel = travelFor(club, selected);
                          const overnight =
                            travel !== null &&
                            needsOvernight(travel, threshold);
                          return (
                            <tr key={club.clubName}>
                              <th scope="row">{club.clubName}</th>
                              <td>{club.count}</td>
                              <td>
                                {travel && travel.km < 3 ? (
                                  "På stedet"
                                ) : travel ? (
                                  <>
                                    {formatKm(travel.km)}
                                    <small>
                                      {travel.source === "estimate"
                                        ? "ca. "
                                        : ""}
                                      {formatDuration(travel.minutes)}
                                    </small>
                                  </>
                                ) : (
                                  "–"
                                )}
                              </td>
                              <td>
                                {overnight ? (
                                  <span className={styles.overnightTag}>
                                    Overnatting
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                  {selectedSummary.unknown > 0 ? (
                    <p className={styles.hint}>
                      {selectedSummary.unknown} deltaker
                      {selectedSummary.unknown === 1 ? "" : "e"} mangler klubb,
                      eller klubben finnes ikke i klubblista.
                    </p>
                  ) : null}
                </>
              ) : (
                <p className={styles.empty}>
                  Kursstedet har ingen koordinater ennå. Legg inn adressen
                  under, så kommer det på kartet.
                </p>
              )}
            </>
          ) : (
            <>
              <div className={styles.panelHead}>
                <div>
                  <p className={styles.kicker}>{levelLabels[level]}</p>
                  <h2>Velg et kurssted</h2>
                  <p className={styles.address}>
                    Trykk på et sted for å se reiseveien fra klubbene.
                  </p>
                </div>
              </div>
              <ol className={styles.courseList}>
                {[...visibleCourses]
                  .sort((a, b) => b.participantCount - a.participantCount)
                  .map((course) => {
                    const summary = summarize(course, threshold);
                    return (
                      <li key={course.id}>
                        <button
                          onClick={() => setSelectedId(course.id)}
                          type="button"
                        >
                          <span>
                            <strong>
                              {course.locationName ?? course.title}
                            </strong>
                            <small>
                              {course.level}
                              {hasPoint(course) ? "" : " · ikke på kartet"}
                            </small>
                          </span>
                          <span className={styles.listCount}>
                            {course.participantCount}
                          </span>
                          <span
                            className={styles.listOvernight}
                            title="Trenger trolig overnatting"
                          >
                            {summary.overnight > 0
                              ? `${String(summary.overnight)} overnatt.`
                              : ""}
                          </span>
                        </button>
                      </li>
                    );
                  })}
              </ol>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}
