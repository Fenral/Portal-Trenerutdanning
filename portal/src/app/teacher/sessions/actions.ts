"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  isUuid,
  parseProgramItemInput,
  sessionDays,
} from "@/features/learning/session-program";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Kurslærerens redigering av samlingssiden: fritekst og program. Tilgangen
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

function back(sessionId: string, notice: string): never {
  redirect(`/teacher/sessions/${sessionId}?notice=${notice}`);
}

function refresh(sessionId: string) {
  revalidatePath(`/teacher/sessions/${sessionId}`);
  revalidatePath("/teacher/sessions");
  revalidatePath("/student/sessions", "layout");
}

export async function saveSessionNoteAction(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const body = text(formData, "body").replace(/\r\n/g, "\n").trim();
  if (body.length > 4000) back(sessionId, "note-error");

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
  if (result.error) back(sessionId, "note-error");

  refresh(sessionId);
  back(sessionId, "note-saved");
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
  if (session.error || !session.data) back(sessionId, "program-error");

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
  if (!input) back(sessionId, "program-invalid");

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
  if (result.error) back(sessionId, "program-error");

  refresh(sessionId);
  back(sessionId, "program-saved");
}

export async function deleteProgramItemAction(formData: FormData) {
  const sessionId = sessionIdFrom(formData);
  const itemId = text(formData, "itemId");
  if (!isUuid(itemId)) back(sessionId, "program-error");

  const client = await createSupabaseServerClient();
  const result = await client
    .from("session_program_items")
    .delete()
    .eq("id", itemId)
    .eq("course_session_id", sessionId);
  if (result.error) back(sessionId, "program-error");

  refresh(sessionId);
  back(sessionId, "program-deleted");
}
