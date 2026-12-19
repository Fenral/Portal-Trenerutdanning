"use client";

import "leaflet/dist/leaflet.css";

import type * as Leaflet from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  arcPath,
  buildClubFlows,
  type ClubFlow,
} from "@/features/locations/flows";
import type { CourseLocation } from "@/features/locations/load-location-map";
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
type View = "steder" | "flyt";
type Point = Readonly<{ lat: number | null; lng: number | null }>;

/* Kjøreruten brukes bare til km og tid; selve veien tegnes ikke. */
type Route = TravelEstimate;

const NORWAY_BOUNDS: [[number, number], [number, number]] = [
  [57.8, 4.5],
  [71.2, 31.1],
];

const OSRM = "https://router.project-osrm.org/route/v1/driving";
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/* Ruter hentes én gang per side og deles mellom valg. */
const routeCache = new Map<string, Route | "failed">();

function routeKey(club: Point, course: Point): string {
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
      `${OSRM}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`,
      { referrerPolicy: "strict-origin-when-cross-origin" },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as {
      routes?: { distance: number; duration: number }[];
    };
    const route = body.routes?.[0];
    if (!route) return null;
    return {
      km: route.distance / 1000,
      minutes: route.duration / 60,
      source: "route",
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

function travelFor(club: Point, course: Point): Route | null {
  if (!hasPoint(club) || !hasPoint(course)) return null;
  const cached = routeCache.get(routeKey(club, course));
  if (cached && cached !== "failed") return cached;
  return estimateTravel(club, course);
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

/* Trenerflyten: partikler som beveger seg fra klubbene til kursstedene.
   Med en klubb valgt vises bare dens reiser. */
/** Kartnål (SVG) med spissen nederst på punktet. */
function pinSvg(fill: string): string {
  return `<svg viewBox="0 0 22 30" width="22" height="30" aria-hidden="true"><path d="M11 1C5.5 1 1 5.4 1 10.9c0 7.4 10 18.1 10 18.1s10-10.7 10-18.1C21 5.4 16.5 1 11 1z" fill="${fill}" stroke="#ffffff" stroke-width="1.5"/><circle cx="11" cy="11" r="3.6" fill="#ffffff"/></svg>`;
}

/**
 * Én reise som partikler i en bue fra klubb til kurssted. Kjøreruten tegnes
 * ikke (Sivert 19.12): fra og til er nok. Km og tid i tabellen kommer
 * fortsatt fra kjøreruten når den er hentet.
 */
function drawParticles(
  L: typeof Leaflet,
  layer: Leaflet.LayerGroup,
  {
    from,
    to,
    color,
    count,
    tooltip,
  }: Readonly<{
    from: { lat: number; lng: number };
    to: { lat: number; lng: number };
    color: string;
    count: number;
    tooltip: string;
  }>,
) {
  const path = arcPath(from, to);
  L.polyline(path, {
    color,
    weight: 1 + Math.min(count, 5) * 0.5,
    opacity: 0.25,
    pane: "routes",
    interactive: false,
  }).addTo(layer);
  L.polyline(path, {
    color,
    weight: 3 + Math.min(count, 5),
    opacity: 0.9,
    pane: "routes",
    className: styles.flowParticles,
  })
    .bindTooltip(tooltip, { sticky: true })
    .addTo(layer);
}

function drawFlows(
  L: typeof Leaflet,
  layer: Leaflet.LayerGroup,
  {
    selectedClub,
    coursesById,
    threshold,
  }: Readonly<{
    selectedClub: ClubFlow | null;
    coursesById: ReadonlyMap<string, CourseLocation>;
    threshold: number;
  }>,
): Leaflet.LatLngBounds | null {
  const warning = cssVar("--nivaa-brand-red", "#c8102e");
  const ok = cssVar("--nivaa-success", "#2f7d4f");
  const clubColor = cssVar("--nivaa-accent-active", "#5fb3cd");
  /* Én klubb om gangen; alle samtidig ble uoversiktlig. */
  const shown = selectedClub ? [selectedClub] : [];
  const bounds = L.latLngBounds([]);

  for (const club of shown) {
    for (const { courseId, count } of club.destinations) {
      const course = coursesById.get(courseId);
      if (!course || !hasPoint(course)) continue;
      const travel = travelFor(club, course);
      if (!travel || travel.km < 3) continue;
      const overnight = needsOvernight(travel, threshold);
      const color = overnight ? warning : ok;
      drawParticles(L, layer, {
        from: club,
        to: course,
        color,
        count,
        tooltip: `${club.clubName} → ${course.locationName ?? course.title}: ${String(count)} · ${formatKm(travel.km)} · ${formatDuration(travel.minutes)}`,
      });
      bounds.extend([course.lat, course.lng]);
      bounds.extend([club.lat, club.lng]);
    }
  }

  for (const club of shown) {
    L.circleMarker([club.lat, club.lng], {
      radius: 7,
      color: "#ffffff",
      weight: 3,
      fillColor: clubColor,
      fillOpacity: 1,
      pane: "routes",
    })
      .bindTooltip(`${club.clubName} · ${String(club.total)} deltakere`)
      .addTo(layer);
  }

  return bounds.isValid() ? bounds : null;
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
  initialView = "steder",
}: Readonly<{
  courses: CourseLocation[];
  initialSelectedId: string | null;
  initialView?: View;
}>) {
  const [level, setLevel] = useState<LevelFilter>("alle");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId,
  );
  const [threshold, setThreshold] = useState<number>(DEFAULT_OVERNIGHT_MINUTES);
  const [view, setView] = useState<View>(initialView);
  const [selectedClubKey, setSelectedClubKey] = useState<string | null>(null);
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
  const clubFlows = useMemo(
    () => buildClubFlows(visibleCourses),
    [visibleCourses],
  );
  const coursesById = useMemo(
    () => new Map(courses.map((course) => [course.id, course])),
    [courses],
  );
  const clubsByName = useMemo(
    () =>
      [...clubFlows].sort((a, b) => a.clubName.localeCompare(b.clubName, "nb")),
    [clubFlows],
  );
  /* I trenerflyten vises alltid én klubb: valgt klubb, ellers den største. */
  const selectedClub =
    clubFlows.find((club) => club.key === selectedClubKey) ??
    clubFlows[0] ??
    null;

  function stepClub(delta: number) {
    if (clubsByName.length === 0) return;
    const index = clubsByName.findIndex(
      (club) => club.key === selectedClub?.key,
    );
    const next = (index + delta + clubsByName.length) % clubsByName.length;
    showClub(clubsByName[next].key);
  }

  function showCourse(courseId: string) {
    setView("steder");
    setSelectedId(courseId);
  }

  function showClub(key: string | null) {
    setView("flyt");
    setSelectedClubKey(key);
  }

  /* Kartet lages én gang. Leaflet bruker window, så det lastes i nettleseren. */
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !mapElement.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(mapElement.current, {
        scrollWheelZoom: false,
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

  /* Kursstedene som kartnåler. */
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
      /* Kartnål uten tall: nålen viser bare hvor kurset er. */
      const fill = isSelected
        ? gold
        : course.participantCount > 0
          ? primary
          : muted;
      const marker = L.marker([course.lat, course.lng], {
        icon: L.divIcon({
          className: styles.pin,
          html: pinSvg(fill),
          iconSize: [22, 30],
          iconAnchor: [11, 29],
          popupAnchor: [0, -26],
        }),
        keyboard: true,
        title: course.locationName ?? course.title,
        zIndexOffset: isSelected ? 1000 : 0,
      });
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
      marker.on("click", () => showCourse(course.id));
      marker.on("mouseover", () => marker.openPopup());
      marker.on("mouseout", () => marker.closePopup());
      marker.addTo(layer);
    }

    if (view === "steder" && !selectedId) {
      const points = visibleCourses.filter(hasPoint);
      if (points.length > 1) {
        mapRef.current?.fitBounds(
          L.latLngBounds(points.map((p) => [p.lat, p.lng])),
          { padding: [30, 30] },
        );
      }
    }
  }, [mapReady, visibleCourses, selectedId, view]);

  /* Hent ekte veiruter for det som er valgt, én om gangen (OSRM-demoserveren
     tåler ikke mange kall i slengen). */
  const wantedRoutes = useMemo((): [Point, Point][] => {
    if (view === "steder" && selected && hasPoint(selected)) {
      return selected.clubs.filter(hasPoint).map((club) => [club, selected]);
    }
    if (view === "flyt" && selectedClub) {
      return selectedClub.destinations
        .map(({ courseId }) => coursesById.get(courseId))
        .filter((course): course is CourseLocation =>
          Boolean(course && hasPoint(course)),
        )
        .map((course) => [selectedClub, course]);
    }
    return [];
  }, [view, selected, selectedClub, coursesById]);

  useEffect(() => {
    const missing = wantedRoutes.filter(
      ([from, to]) => !routeCache.has(routeKey(from, to)),
    );
    if (missing.length === 0) return;
    let cancelled = false;
    void (async () => {
      for (const [from, to] of missing) {
        if (cancelled || !hasPoint(from) || !hasPoint(to)) return;
        const route = await fetchRoute(from, to);
        routeCache.set(routeKey(from, to), route ?? "failed");
        if (!cancelled) setRouteVersion((value) => value + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [wantedRoutes]);

  /* Reiseveier fra klubbene til valgt kurssted. */
  useEffect(() => {
    const L = leafletRef.current;
    const layer = routeLayerRef.current;
    if (!mapReady || !L || !layer) return;
    layer.clearLayers();
    if (view === "flyt") {
      const bounds = drawFlows(L, layer, {
        selectedClub,
        coursesById,
        threshold,
      });
      if (bounds) {
        mapRef.current?.fitBounds(bounds.pad(0.1), { maxZoom: 9 });
      }
      return;
    }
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
      if (travel.km >= 3) {
        drawParticles(L, layer, {
          from: club,
          to: course,
          color,
          count: club.count,
          tooltip: `${club.clubName}: ${formatKm(travel.km)} · ${formatDuration(travel.minutes)}`,
        });
      }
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
    // routeVersion: tegn på nytt når en ny veirute er hentet. drawFlows
    // leser bare tilstand som allerede står i lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, selected, threshold, routeVersion, view, selectedClub]);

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
        <div className={styles.toolGroup}>
          <div className={styles.segmented} role="group" aria-label="Visning">
            <button
              aria-pressed={view === "steder"}
              onClick={() => setView("steder")}
              type="button"
            >
              Kurssteder
            </button>
            <button
              aria-pressed={view === "flyt"}
              onClick={() => setView("flyt")}
              type="button"
            >
              Trenerflyt
            </button>
          </div>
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
          <div className={styles.clubPicker}>
            <label htmlFor="klubbvalg">Klubb</label>
            <button
              aria-label="Forrige klubb"
              disabled={clubsByName.length < 2}
              onClick={() => stepClub(-1)}
              type="button"
            >
              ‹
            </button>
            <select
              id="klubbvalg"
              onChange={(event) => showClub(event.target.value || null)}
              value={view === "flyt" ? (selectedClub?.key ?? "") : ""}
            >
              {view === "flyt" && selectedClub ? null : (
                <option value="">Velg klubb …</option>
              )}
              {clubsByName.map((club) => (
                <option key={club.key} value={club.key}>
                  {club.clubName} ({club.total})
                </option>
              ))}
            </select>
            <button
              aria-label="Neste klubb"
              disabled={clubsByName.length < 2}
              onClick={() => stepClub(1)}
              type="button"
            >
              ›
            </button>
          </div>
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
            {view === "flyt" ? (
              <>
                <span data-dot="club" /> Golfklubb
              </>
            ) : null}
            <span data-dot="course" /> Kurssted
            <span data-dot="ok" /> Under grensen
            <span data-dot="overnight" /> Over grensen
          </p>
        </div>

        <aside className={styles.panel}>
          {view === "flyt" ? (
            <ClubPanel
              club={selectedClub}
              clubs={clubFlows}
              coursesById={coursesById}
              onSelectClub={showClub}
              onSelectCourse={showCourse}
              routeVersion={routeVersion}
              threshold={threshold}
            />
          ) : selected ? (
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
                      ? "Henter kjøretid …"
                      : routeStatus === "estimate"
                        ? "Noen ruter er anslått (luftlinje × 1,3, 70 km/t)."
                        : routeStatus === "done"
                          ? "Km og tid etter kjørevei (OSRM), uten pauser."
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

function travelCell(travel: Route | null) {
  if (!travel) return "–";
  if (travel.km < 3) return "På stedet";
  return (
    <>
      {formatKm(travel.km)}
      <small>
        {travel.source === "estimate" ? "ca. " : ""}
        {formatDuration(travel.minutes)}
      </small>
    </>
  );
}

function ClubPanel({
  club,
  clubs,
  coursesById,
  onSelectClub,
  onSelectCourse,
  threshold,
}: Readonly<{
  club: ClubFlow | null;
  clubs: readonly ClubFlow[];
  coursesById: ReadonlyMap<string, CourseLocation>;
  onSelectClub: (key: string) => void;
  onSelectCourse: (courseId: string) => void;
  /** Bare for å tegne på nytt når en ekte rute er hentet. */
  routeVersion: number;
  threshold: number;
}>) {
  function overnightFor(flow: ClubFlow): number {
    let total = 0;
    for (const { courseId, count } of flow.destinations) {
      const course = coursesById.get(courseId);
      const travel = course ? travelFor(flow, course) : null;
      if (travel && needsOvernight(travel, threshold)) total += count;
    }
    return total;
  }

  const clubList =
    clubs.length === 0 ? (
      <p className={styles.empty}>Ingen deltakere med kjent klubb ennå.</p>
    ) : (
      <ol className={styles.courseList}>
        {clubs.map((flow) => {
          const overnight = overnightFor(flow);
          return (
            <li key={flow.key}>
              <button
                aria-current={flow.key === club?.key ? "true" : undefined}
                onClick={() => onSelectClub(flow.key)}
                type="button"
              >
                <span>
                  <strong>{flow.clubName}</strong>
                  <small>
                    Til{" "}
                    {flow.destinations
                      .map(
                        ({ courseId }) =>
                          coursesById.get(courseId)?.locationName ??
                          coursesById.get(courseId)?.title ??
                          "",
                      )
                      .join(", ")}
                  </small>
                </span>
                <span className={styles.listCount}>{flow.total}</span>
                <span
                  className={styles.listOvernight}
                  title="Trenger trolig overnatting"
                >
                  {overnight > 0 ? `${String(overnight)} overnatt.` : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    );

  if (!club) {
    return (
      <>
        <div className={styles.panelHead}>
          <div>
            <p className={styles.kicker}>Trenerflyt</p>
            <h2>Hvor trenerne kommer fra</h2>
          </div>
        </div>
        {clubList}
      </>
    );
  }

  const overnight = overnightFor(club);
  return (
    <>
      <div className={styles.panelHead}>
        <div>
          <p className={styles.kicker}>Golfklubb</p>
          <h2>{club.clubName}</h2>
          <p className={styles.address}>
            {club.total} deltakere på{" "}
            {club.destinations.length === 1
              ? "ett kurs"
              : `${String(club.destinations.length)} kurs`}
          </p>
        </div>
      </div>
      <dl className={styles.panelFigures}>
        <div data-tone="warning">
          <dt>Overnatting</dt>
          <dd>{overnight}</dd>
        </div>
        <div>
          <dt>Dagstur</dt>
          <dd>{club.total - overnight}</dd>
        </div>
      </dl>
      <table className={styles.travelTable}>
        <thead>
          <tr>
            <th scope="col">Kurssted</th>
            <th scope="col">Delt.</th>
            <th scope="col">Én vei</th>
            <th scope="col">
              <span className="nivaa-sr-only">Overnatting</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {club.destinations.map(({ courseId, count }) => {
            const course = coursesById.get(courseId);
            if (!course) return null;
            const travel = travelFor(club, course);
            return (
              <tr key={courseId}>
                <th scope="row">
                  <button
                    className={styles.linkButton}
                    onClick={() => onSelectCourse(courseId)}
                    type="button"
                  >
                    {course.locationName ?? course.title}
                  </button>
                  <small className={styles.levelNote}>{course.level}</small>
                </th>
                <td>{count}</td>
                <td>{travelCell(travel)}</td>
                <td>
                  {travel && needsOvernight(travel, threshold) ? (
                    <span className={styles.overnightTag}>Overnatting</span>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h3 className={styles.otherClubs}>Andre klubber</h3>
      {clubList}
    </>
  );
}
