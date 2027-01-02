"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { parseLecturerInput } from "@/features/learning/session-people";
import { parsePresentationUrl } from "@/features/learning/session-presentations";
import {
  isUuid,
  parseProgramItemInput,
  sessionDays,
} from "@/features/learning/session-program";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Redigering av samlingssiden: fritekst, program, undervisere og presentasjon. Tilgangen
 * avgjøres av RLS (kurslærer eller kursleder på kurset, eller administrator).
 */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function sessionIdFrom(formData: FormData): string {
  const sessionId = text(formData, "sessionId");
  if (!isUuid(sessionId)) redirect("/teacher/sessions");
  return sessionId;
}

/** Skjemaene brukes også på administratorens samlingsside. */
function back(formData: FormData, notice: string): never {
  const sessionId = text(formData, "sessionId");
  const courseRunId = text(formData, "adminCourseRunId");
  redirect(
    isUuid(courseRunId)
      ? `/admin/courses/${courseRunId}/samlinger/${sessionId}?notice=${notice}`
      : `/teacher/sessions/${sessionId}?notice=${notice}`,
  );
}

function refresh(sessionId: string) {
  revalidatePath("/admin/courses", "layout");
  revalidatePath(`/teacher/sessions/${sessionId}`);
  revalidatePath("/teacher/sessions");
  revalidatePath("/student/sessions", "layout");
}

export async function saveSessionNoteAction(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const body = text(formData, "body").replace(/\r\n/g, "\n").trim();
  if (body.length > 4000) back(formData, "note-error");

  const client = await createSupabaseServerClient();
  const profile = await client.rpc("current_profile");
  const profileId =
    ((profile.data ?? []) as { profile_id: string }[])[0]?.profile_id ?? null;
  const result = await client.from("course_session_notes").upsert({
    course_session_id: sessionId,
    body,
    updated_by: profileId,
    updated_at: new Date().toISOString(),
  });
  if (result.error) back(formData, "note-error");

  refresh(sessionId);
  back(formData, "note-saved");
}

export async function saveProgramItemAction(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const itemId = text(formData, "itemId");
  const client = await createSupabaseServerClient();

  const session = await client
    .from("course_sessions")
    .select("starts_at,ends_at")
    .eq("id", sessionId)
    .maybeSingle();
  if (session.error || !session.data) back(formData, "program-error");

  const input = parseProgramItemInput(
    {
      day: text(formData, "day"),
      startTime: text(formData, "startTime"),
      endTime: text(formData, "endTime"),
      title: text(formData, "title"),
      note: text(formData, "note"),
      linkUrl: text(formData, "linkUrl"),
      resourceItemId: text(formData, "resourceItemId"),
    },
    sessionDays(session.data.starts_at, session.data.ends_at),
  );
  if (!input) back(formData, "program-invalid");

  const result =
    itemId && isUuid(itemId)
      ? await client
          .from("session_program_items")
          .update(input)
          .eq("id", itemId)
          .eq("course_session_id", sessionId)
      : await client
          .from("session_program_items")
          .insert({ ...input, course_session_id: sessionId });
  if (result.error) back(formData, "program-error");

  refresh(sessionId);
  back(formData, "program-saved");
}

export async function deleteProgramItemAction(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const itemId = text(formData, "itemId");
  if (!isUuid(itemId)) back(formData, "program-error");

  const client = await createSupabaseServerClient();
  const result = await client
    .from("session_program_items")
    .delete()
    .eq("id", itemId)
    .eq("course_session_id", sessionId);
  if (result.error) back(formData, "program-error");

  refresh(sessionId);
  back(formData, "program-deleted");
}

export async function saveLecturerAction(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const lecturerId = text(formData, "lecturerId");
  const input = parseLecturerInput({
    name: text(formData, "name"),
    consent: text(formData, "consent") === "on",
    phone: text(formData, "phone"),
    email: text(formData, "email"),
  });
  if (!input) back(formData, "lecturer-invalid");

  const client = await createSupabaseServerClient();
  const result = isUuid(lecturerId)
    ? await client
        .from("session_lecturers")
        .update(input)
        .eq("id", lecturerId)
        .eq("course_session_id", sessionId)
        .select("id")
    : await client
        .from("session_lecturers")
        .insert({ ...input, course_session_id: sessionId })
        .select("id");
  if (result.error || !result.data?.length) back(formData, "lecturer-error");

  refresh(sessionId);
  back(formData, "lecturer-saved");
}

export async function deleteLecturerAction(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const lecturerId = text(formData, "lecturerId");
  if (!isUuid(lecturerId)) back(formData, "lecturer-error");

  const client = await createSupabaseServerClient();
  const result = await client
    .from("session_lecturers")
    .delete()
    .eq("id", lecturerId)
    .eq("course_session_id", sessionId);
  if (result.error) back(formData, "lecturer-error");

  refresh(sessionId);
  back(formData, "lecturer-deleted");
}

export async function savePresentationAction(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const url = parsePresentationUrl(
    text(formData, "url"),
    text(formData, "defaultUrl") || null,
  );
  if (url === undefined) back(formData, "presentation-invalid");

  const client = await createSupabaseServerClient();
  const result = await client.from("course_session_presentations").upsert({
    course_session_id: sessionId,
    url,
    is_visible: text(formData, "visible") === "on",
    updated_at: new Date().toISOString(),
  });
  if (result.error) back(formData, "presentation-error");

  refresh(sessionId);
  back(formData, "presentation-saved");
}
