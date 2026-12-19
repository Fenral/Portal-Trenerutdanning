/**
 * Anslag på reisevei når vi ikke har en ekte veirute. Luftlinje ganges med en
 * veifaktor, og tiden regnes med en snittfart. Tallene er bevisst grove:
 * kartsiden henter ekte kjørerute (OSRM) når nettleseren får svar, og viser
 * da den i stedet.
 */
export const ROAD_FACTOR = 1.3;
export const AVERAGE_SPEED_KMH = 70;

/** Standardgrense: mer enn så mange minutter kjøring hver vei gir overnatting. */
export const DEFAULT_OVERNIGHT_MINUTES = 120;
export const OVERNIGHT_OPTIONS_MINUTES = [90, 120, 150, 180] as const;

export type LatLng = Readonly<{ lat: number; lng: number }>;

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineKm(from: LatLng, to: LatLng): number {
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export type TravelEstimate = Readonly<{
  km: number;
  minutes: number;
  source: "estimate" | "route";
}>;

export function estimateTravel(from: LatLng, to: LatLng): TravelEstimate {
  const km = haversineKm(from, to) * ROAD_FACTOR;
  return {
    km,
    minutes: (km / AVERAGE_SPEED_KMH) * 60,
    source: "estimate",
  };
}

export function needsOvernight(
  travel: Pick<TravelEstimate, "minutes">,
  thresholdMinutes: number,
): boolean {
  return travel.minutes > thresholdMinutes;
}

export function formatKm(km: number): string {
  if (km < 10)
    return `${km.toLocaleString("nb-NO", { maximumFractionDigits: 1 })} km`;
  return `${Math.round(km).toLocaleString("nb-NO")} km`;
}

export function formatDuration(minutes: number): string {
  const rounded = Math.max(1, Math.round(minutes / 5) * 5);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours} t` : `${hours} t ${rest} min`;
}

export function formatThreshold(minutes: number): string {
  const hours = minutes / 60;
  return `${hours.toLocaleString("nb-NO", { maximumFractionDigits: 1 })} t`;
}
