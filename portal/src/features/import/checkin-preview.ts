import type { SupabaseClient } from "@supabase/supabase-js";

import {
  activeCourses,
  allowsOneCourseOnly,
} from "@/features/courses/one-course";
import {
  missingDiplomaText,
  previousLevel,
  previousLevelForCourse,
  profilesWithLevel,
} from "@/features/courses/previous-level";

import {
  planCheckinImport,
  type CheckinPerson,
  type CheckinPlan,
} from "./checkin-plan";

/** Puljer: én `.in()`-liste med tusenvis av e-poster sprenger URL-grensen. */
const EMAIL_BATCH_SIZE = 200;

export type CheckinPreview = CheckinPlan &
  Readonly<{
    /** Antall som meldes på uten diplom fra nivået under. Bare et varsel. */
    missingDiploma: number;
  }>;

type ProfileRow = Readonly<{
  id: string;
  display_name: string | null;
  normalized_email: string | null;
  club_name: string | null;
  phone: string | null;
  birth_year: number | null;
  gender: string | null;
}>;

const PROFILE_COLUMNS =
  "id,display_name,normalized_email,club_name,phone,birth_year,gender";

function personFrom(
  profile: ProfileRow,
  options: Readonly<{
    enrolled: boolean;
    onCourse: boolean;
    otherCourse?: string;
    mentor?: { full_name: string; email: string | null };
  }>,
): CheckinPerson {
  return {
    email: profile.normalized_email ?? "",
    displayName: profile.display_name ?? "",
    clubName: profile.club_name ?? "",
    phone: profile.phone ?? null,
    birthYear: profile.birth_year ?? null,
    gender: profile.gender ?? null,
    enrolled: options.enrolled,
    onCourse: options.onCourse,
    otherCourse: options.otherCourse ?? null,
    mentorName: options.mentor?.full_name ?? null,
    mentorEmail: options.mentor?.email ?? null,
  };
}

/**
 * Forhåndsvisningens sammenligningsgrunnlag — det ene stedet det bygges.
 *
 * Lagringen (`commit_checkin_import`) matcher profiler GLOBALT på
 * `normalized_email`, ikke bare mot kursets deltakere. Skal forhåndsvisningen
 * love det lagringen gjør, må den se det samme: en profil fra et annet kurs er
 * «oppdater» (og meldes på), aldri «ny». Derfor to pass — først kursets egne
 * deltakere, så et oppslag mot registeret for e-postene som ble til overs.
 *
 * Kaster med administratorvendt norsk tekst; kalleren viser den som den er.
 */
export async function planCheckinPreview(
  adminClient: SupabaseClient,
  /** null: kurset opprettes sammen med importen og har ingen deltakere. */
  courseRunId: string | null,
  sheet: readonly (readonly string[])[],
  /** Trinnet («T1»–«T3») når kurset opprettes sammen med importen. */
  newCourseLevel?: string,
): Promise<CheckinPreview> {
  const enrollments = courseRunId
    ? await adminClient
        .from("enrollments")
        .select("id,profile_id,status")
        .eq("course_run_id", courseRunId)
    : {
        data: [] as { id: string; profile_id: string; status: string }[],
        error: null,
      };
  if (enrollments.error) {
    throw new Error("Fikk ikke lest dagens deltakere.");
  }

  const profileIds = (enrollments.data ?? []).map((row) => row.profile_id);
  const profiles = profileIds.length
    ? await adminClient
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .in("id", profileIds)
    : { data: [] as ProfileRow[], error: null };
  if (profiles.error) {
    throw new Error("Fikk ikke lest deltakerprofilene.");
  }

  const mentors = courseRunId
    ? await adminClient
        .from("practice_supervisors")
        .select(
          "enrollment_id,full_name,email,enrollments!inner(course_run_id)",
        )
        .eq("enrollments.course_run_id", courseRunId)
    : { data: [], error: null };
  if (mentors.error) throw new Error("Fikk ikke lest kontaktpersonene.");
  const mentorByEnrollment = new Map(
    (mentors.data ?? []).map((row) => [row.enrollment_id as string, row]),
  );
  const mentorByProfile = new Map(
    (enrollments.data ?? []).map((row) => [
      row.profile_id,
      mentorByEnrollment.get(row.id),
    ]),
  );

  const statusByProfile = new Map(
    (enrollments.data ?? []).map((row) => [row.profile_id, row.status]),
  );
  const existing: CheckinPerson[] = ((profiles.data ?? []) as ProfileRow[]).map(
    (profile) =>
      personFrom(profile, {
        enrolled: statusByProfile.get(profile.id) === "active",
        onCourse: true,
        mentor: mentorByProfile.get(profile.id),
      }),
  );

  const plan = planCheckinImport(sheet, existing);
  const knownEmails = new Set(existing.map((person) => person.email));
  const unknownEmails = [
    ...new Set(
      plan.rows.flatMap((row) =>
        row.person && !knownEmails.has(row.person.email)
          ? [row.person.email]
          : [],
      ),
    ),
  ];
  if (unknownEmails.length === 0) return { ...plan, missingDiploma: 0 };

  const limited = await allowsOneCourseOnly(adminClient, courseRunId);
  const globalProfiles: CheckinPerson[] = [];
  const idByEmail = new Map<string, string>();
  for (let start = 0; start < unknownEmails.length; start += EMAIL_BATCH_SIZE) {
    const batch = await adminClient
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .in(
        "normalized_email",
        unknownEmails.slice(start, start + EMAIL_BATCH_SIZE),
      );
    if (batch.error) {
      throw new Error("Fikk ikke lest profilregisteret.");
    }
    const found = (batch.data ?? []) as ProfileRow[];
    const active = limited
      ? await activeCourses(
          adminClient,
          found.map((profile) => profile.id),
        )
      : new Map<string, string>();
    for (const profile of found) {
      idByEmail.set(profile.normalized_email ?? "", profile.id);
      globalProfiles.push(
        personFrom(profile, {
          enrolled: false,
          onCourse: false,
          otherCourse: active.get(profile.id),
        }),
      );
    }
  }

  const full =
    globalProfiles.length > 0
      ? planCheckinImport(sheet, [...existing, ...globalProfiles])
      : plan;

  const level = courseRunId
    ? await previousLevelForCourse(adminClient, courseRunId)
    : previousLevel(newCourseLevel ?? "");
  if (level === null) return { ...full, missingDiploma: 0 };

  // Bare dem importen melder på nå. De som er på kurset, er alt tatt opp.
  const qualified = await profilesWithLevel(
    adminClient,
    [...idByEmail.values()],
    level,
  );
  let missingDiploma = 0;
  const rows = full.rows.map((row) => {
    if (
      !row.person ||
      (row.status !== "ny" && row.status !== "oppdater") ||
      knownEmails.has(row.person.email) ||
      qualified.has(idByEmail.get(row.person.email) ?? "")
    ) {
      return row;
    }
    missingDiploma += 1;
    return {
      ...row,
      reason: [`${missingDiplomaText(level)}.`, row.reason]
        .filter(Boolean)
        .join(" "),
      flagged: true,
    };
  });
  return { ...full, rows, missingDiploma };
}
