"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { attendanceReturnPath, withNotice } from "@/features/attendance/batch";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CatchUpCandidate = Readonly<{
  enrollmentId: string;
  name: string;
  club: string | null;
  courseTitle: string;
  /** Samlingene deltakeren mangler; den med samme nummer står først. */
  sessions: readonly Readonly<{ id: string; title: string }>[];
}>;

export type CatchUpSearchState = Readonly<{
  query: string;
  candidates: readonly CatchUpCandidate[] | null;
  error: string | null;
}>;

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function searchCatchUpAction(
  _previous: CatchUpSearchState,
  formData: FormData,
): Promise<CatchUpSearchState> {
  const query = textValue(formData, "query");
  if (query.length < 3) {
    return { query, candidates: null, error: "Skriv minst tre bokstaver." };
  }
  const client = await createSupabaseServerClient();
  const result = await client.rpc("search_catch_up_participants", {
    target_session_id: textValue(formData, "hostSessionId"),
    search_text: query,
  });
  if (result.error) {
    return { query, candidates: null, error: "Søket virket ikke. Prøv igjen." };
  }
  const rows = (result.data ?? []) as {
    enrollment_id: string;
    display_name: string;
    club_name: string | null;
    course_title: string;
    sessions: { id: string; title: string }[];
  }[];
  return {
    query,
    error: null,
    candidates: rows.map((row) => ({
      enrollmentId: row.enrollment_id,
      name: row.display_name,
      club: row.club_name,
      courseTitle: row.course_title,
      sessions: row.sessions,
    })),
  };
}

/** Oppmøtet teller på deltakerens eget kurs, så alle visninger må friskes opp. */
function finish(returnPath: string, notice: string): never {
  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  redirect(
    withNotice(attendanceReturnPath(returnPath, "/teacher/attendance"), notice),
  );
}

/** Avtalen gjør at deltakeren står i oppmøtelista på begge kursene. */
export async function planCatchUpAction(formData: FormData): Promise<never> {
  const client = await createSupabaseServerClient();
  const result = await client.rpc("plan_catch_up", {
    target_host_session_id: textValue(formData, "hostSessionId"),
    target_enrollment_id: textValue(formData, "enrollmentId"),
    target_session_id: textValue(formData, "sessionId"),
  });
  finish(
    textValue(formData, "returnPath"),
    result.error ? "catch-up-error" : "catch-up-saved",
  );
}

export async function removeCatchUpAction(
  target: Readonly<{
    hostSessionId: string;
    enrollmentId: string;
    returnPath: string;
  }>,
): Promise<never> {
  const client = await createSupabaseServerClient();
  const result = await client.rpc("remove_catch_up", {
    target_host_session_id: target.hostSessionId,
    target_enrollment_id: target.enrollmentId,
  });
  finish(
    target.returnPath,
    result.error ? "catch-up-remove-error" : "catch-up-removed",
  );
}
