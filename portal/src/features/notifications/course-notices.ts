import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Det som står om kurset i e-posten til en ny kurslærer og til en deltaker
 * som er flyttet. Leses når e-posten sendes, så datoene alltid er de nyeste.
 */
export type CourseFacts = Readonly<{
  location: string | null;
  sessions: readonly Readonly<{
    title: string;
    startsAt: string;
    endsAt: string;
    location: string | null;
  }>[];
  teachers: readonly Readonly<{
    name: string;
    phone: string | null;
    email: string;
  }>[];
}>;

const dates = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "long",
  timeZone: "Europe/Oslo",
});

/** Samlinger som er holdt, er tatt ut: mottakeren trenger det som kommer. */
export function courseFactsText(
  facts: CourseFacts,
  now: Date,
  options: Readonly<{ teachers: boolean }>,
): string {
  const upcoming = facts.sessions.filter(
    (session) => new Date(session.endsAt) > now,
  );
  return [
    ...(facts.location ? [`Sted: ${facts.location}`] : []),
    ...(upcoming.length
      ? [
          "Samlinger:",
          ...upcoming.map((session) => {
            const when = dates.formatRange(
              new Date(session.startsAt),
              new Date(session.endsAt),
            );
            const elsewhere =
              session.location && session.location !== facts.location
                ? `, ${session.location}`
                : "";
            return `- ${session.title}: ${when}${elsewhere}`;
          }),
        ]
      : []),
    ...(options.teachers && facts.teachers.length
      ? [
          "Kurslærer:",
          ...facts.teachers.map(
            (teacher) =>
              `- ${[teacher.name, teacher.phone, teacher.email]
                .filter(Boolean)
                .join(", ")}`,
          ),
        ]
      : []),
  ].join("\n");
}

export async function loadCourseFacts(
  client: SupabaseClient,
  courseRunId: string,
): Promise<CourseFacts> {
  const [run, sessions, roles] = await Promise.all([
    client
      .from("course_runs")
      .select("location_name")
      .eq("id", courseRunId)
      .single(),
    client
      .from("course_sessions")
      .select("title,starts_at,ends_at,location_text")
      .eq("course_run_id", courseRunId)
      .order("starts_at"),
    client
      .from("role_assignments")
      .select(
        "profiles!role_assignments_profile_id_fkey(display_name,normalized_email,phone)",
      )
      .eq("course_run_id", courseRunId)
      .in("role", ["course_teacher", "course_lead"])
      .is("revoked_at", null),
  ]);
  for (const { error } of [run, sessions, roles]) {
    if (error) throw new Error(`COURSE_FACTS_QUERY_FAILED:${error.message}`);
  }
  const teachers = new Map(
    (
      (roles.data ?? []) as unknown as {
        profiles: {
          display_name: string;
          normalized_email: string;
          phone: string | null;
        };
      }[]
    ).map(({ profiles }) => [
      profiles.normalized_email,
      {
        name: profiles.display_name,
        email: profiles.normalized_email,
        phone: profiles.phone?.trim() || null,
      },
    ]),
  );
  return {
    location: (run.data?.location_name as string | null) ?? null,
    sessions: (sessions.data ?? []).map((session) => ({
      title: session.title as string,
      startsAt: session.starts_at as string,
      endsAt: session.ends_at as string,
      location: (session.location_text as string | null) ?? null,
    })),
    teachers: [...teachers.values()].sort((left, right) =>
      left.name.localeCompare(right.name, "nb-NO"),
    ),
  };
}
