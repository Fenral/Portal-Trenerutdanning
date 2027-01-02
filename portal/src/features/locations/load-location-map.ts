import type { SupabaseClient } from "@supabase/supabase-js";

import { findGolfClub } from "./golf-clubs";

/**
 * Data til kartsiden. Bare klubbnavn og antall går til nettleseren, aldri
 * navn på deltakere.
 */
export type ClubGroup = Readonly<{
  /** Klubbnavnet slik det står på deltakerne (første skrivemåte). */
  clubName: string;
  count: number;
  lat: number | null;
  lng: number | null;
}>;

export type CourseLocation = Readonly<{
  id: string;
  level: "T1" | "T2" | "T3";
  title: string;
  startYear: number;
  locationName: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  participantCount: number;
  clubs: ClubGroup[];
  /** Deltakere uten klubb, eller med en klubb vi ikke har plassering for. */
  unknownClubCount: number;
}>;

type RunRow = Readonly<{
  id: string;
  title: string;
  start_year: number;
  location_name: string | null;
  location_address: string | null;
  location_lat: number | null;
  location_lng: number | null;
  course_templates: { code: string } | { code: string }[] | null;
}>;

type EnrollmentRow = Readonly<{
  course_run_id: string;
  profiles:
    { club_name: string | null } | { club_name: string | null }[] | null;
}>;

function one<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function levelOf(code: string | undefined): CourseLocation["level"] | null {
  return code === "T1" || code === "T2" || code === "T3" ? code : null;
}

export async function loadCourseLocations(
  adminClient: SupabaseClient,
): Promise<CourseLocation[]> {
  const [runsResult, enrollmentsResult] = await Promise.all([
    adminClient
      .from("course_runs")
      .select(
        "id,title,start_year,location_name,location_address,location_lat,location_lng,course_templates(code)",
      )
      .neq("status", "cancelled")
      .order("start_year")
      .order("location_name"),
    adminClient
      .from("enrollments")
      .select("course_run_id,profiles(club_name)")
      .neq("status", "withdrawn"),
  ]);

  if (runsResult.error || enrollmentsResult.error) {
    throw new Error("COURSE_LOCATIONS_QUERY_FAILED");
  }

  const clubsByRun = new Map<string, Map<string, ClubGroup>>();
  const unknownByRun = new Map<string, number>();
  const totalByRun = new Map<string, number>();

  for (const row of (enrollmentsResult.data ?? []) as EnrollmentRow[]) {
    const runId = row.course_run_id;
    totalByRun.set(runId, (totalByRun.get(runId) ?? 0) + 1);

    const clubName = one(row.profiles)?.club_name?.trim() ?? "";
    const club = findGolfClub(clubName);
    if (!club) {
      unknownByRun.set(runId, (unknownByRun.get(runId) ?? 0) + 1);
      continue;
    }

    const groups = clubsByRun.get(runId) ?? new Map<string, ClubGroup>();
    const existing = groups.get(club.name);
    groups.set(club.name, {
      clubName: existing?.clubName ?? clubName,
      count: (existing?.count ?? 0) + 1,
      lat: club.lat,
      lng: club.lng,
    });
    clubsByRun.set(runId, groups);
  }

  const locations: CourseLocation[] = [];
  for (const run of (runsResult.data ?? []) as RunRow[]) {
    const level = levelOf(one(run.course_templates)?.code);
    if (!level) continue;

    locations.push({
      id: run.id,
      level,
      title: run.title,
      startYear: run.start_year,
      locationName: run.location_name,
      address: run.location_address,
      lat: run.location_lat,
      lng: run.location_lng,
      participantCount: totalByRun.get(run.id) ?? 0,
      clubs: [...(clubsByRun.get(run.id)?.values() ?? [])].sort(
        (a, b) =>
          b.count - a.count || a.clubName.localeCompare(b.clubName, "nb"),
      ),
      unknownClubCount: unknownByRun.get(run.id) ?? 0,
    });
  }

  return locations;
}
