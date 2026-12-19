import type { CourseLocation } from "./load-location-map";

/** Én klubb og hvilke kurs deltakerne derfra reiser til. */
export type ClubFlow = Readonly<{
  key: string;
  clubName: string;
  lat: number;
  lng: number;
  total: number;
  destinations: readonly Readonly<{ courseId: string; count: number }>[];
}>;

export function clubKey(point: { lat: number; lng: number }): string {
  return `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
}

/**
 * Snur kart-dataene fra «per kurssted» til «per klubb», så kartet kan vise
 * trenerflyten: hvor deltakerne kommer fra og hvilke kurs de reiser til.
 * Klubber uten plassering tas ikke med.
 */
export function buildClubFlows(courses: readonly CourseLocation[]): ClubFlow[] {
  const byClub = new Map<
    string,
    {
      clubName: string;
      lat: number;
      lng: number;
      total: number;
      destinations: Map<string, number>;
    }
  >();

  for (const course of courses) {
    if (course.lat === null || course.lng === null) continue;
    for (const club of course.clubs) {
      if (club.lat === null || club.lng === null) continue;
      const key = clubKey({ lat: club.lat, lng: club.lng });
      const entry = byClub.get(key) ?? {
        clubName: club.clubName,
        lat: club.lat,
        lng: club.lng,
        total: 0,
        destinations: new Map<string, number>(),
      };
      entry.total += club.count;
      entry.destinations.set(
        course.id,
        (entry.destinations.get(course.id) ?? 0) + club.count,
      );
      byClub.set(key, entry);
    }
  }

  return [...byClub.entries()]
    .map(([key, entry]) => ({
      key,
      clubName: entry.clubName,
      lat: entry.lat,
      lng: entry.lng,
      total: entry.total,
      destinations: [...entry.destinations.entries()]
        .map(([courseId, count]) => ({ courseId, count }))
        .sort((a, b) => b.count - a.count),
    }))
    .sort(
      (a, b) => b.total - a.total || a.clubName.localeCompare(b.clubName, "nb"),
    );
}

/**
 * En svak bue fra klubb til kurssted, så flyten mellom to steder ikke
 * legger seg oppå en annen rett linje. Grader brukes som plan; buen er
 * pynt, ikke geografi.
 */
export function arcPath(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  segments = 24,
): [number, number][] {
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  const control = {
    lat: from.lat + dLat / 2 - dLng * 0.18,
    lng: from.lng + dLng / 2 + dLat * 0.18,
  };
  const points: [number, number][] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    points.push([
      a * from.lat + b * control.lat + c * to.lat,
      a * from.lng + b * control.lng + c * to.lng,
    ]);
  }
  return points;
}
