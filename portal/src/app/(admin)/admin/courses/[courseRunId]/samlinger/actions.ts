"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  cancelNotice,
  changeNotice,
  currentHours,
  sessionErrorMessage,
  validateSession,
} from "@/features/courses/session-changes";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { loadSession } from "./data";

export type SessionFormState = Readonly<{ message: string | null }>;

const Draft = z.object({
  title: z.string().max(500),
  startsOn: z.union([z.literal(""), z.iso.date()]),
  startsAt: z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}$/)]),
  endsOn: z.union([z.literal(""), z.iso.date()]),
  endsAt: z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}$/)]),
  location: z.string().max(500),
  contact: z.string().trim().max(200),
  type: z.enum(["regular", "youth_drive"]),
  required: z.boolean(),
  hours: z.string().max(3).nullish(),
});

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function parseDraft(raw: string) {
  try {
    return Draft.safeParse(JSON.parse(raw));
  } catch {
    return null;
  }
}

async function requireAdmin() {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();
  return { client, admin };
}

/** Samlingene vises på nesten alle sider i alle tre roller. */
function done(courseRunId: string, notice: string): never {
  revalidatePath("/", "layout");
  redirect(`/admin/courses/${courseRunId}/samlinger?notice=${notice}`);
}

export async function saveSessionAction(
  _previous: SessionFormState,
  formData: FormData,
): Promise<SessionFormState> {
  const { client, admin } = await requireAdmin();
  const courseRunId = text(formData, "courseRunId");
  const sessionId = text(formData, "sessionId") || null;
  const draft = parseDraft(text(formData, "session"));
  if (!z.guid().safeParse(courseRunId).success || !draft?.success) {
    return { message: "Skjemaet kunne ikke leses. Last siden på nytt." };
  }
  const session = validateSession(draft.data);
  if (!session.ok) return { message: session.message };
  if (draft.data.contact.length === 1) {
    return { message: "Skriv hele kontakten i klubben." };
  }

  const before = sessionId
    ? await loadSession(admin, courseRunId, sessionId)
    : null;
  if (sessionId && !before) {
    return { message: sessionErrorMessage("COURSE_SESSION_NOT_FOUND") };
  }

  const notice = changeNotice(before, session.value, new Date());
  const { data: savedId, error } = await client.rpc("save_course_session", {
    target_course_run_id: courseRunId,
    target_session_id: sessionId,
    target_title: session.value.title,
    target_starts_at: session.value.startsAt,
    target_ends_at: session.value.endsAt,
    target_location: session.value.location,
    target_session_type: session.value.type,
    target_is_required: session.value.required,
    announcement_title: notice?.title ?? null,
    announcement_body: notice?.body ?? null,
  });
  if (error) return { message: sessionErrorMessage(error.message) };

  // Urørte timer lagres ikke, så ført oppmøte ikke regnes om uten grunn.
  if (!before || currentHours(before) !== session.value.hours) {
    const hours = await client.rpc("set_session_hours", {
      target_session_id: savedId,
      target_hours: session.value.hours,
    });
    if (hours.error) done(courseRunId, "timer-feil");
  }

  const contact = await client.rpc("set_session_contact", {
    target_session_id: savedId,
    target_contact: draft.data.contact,
  });
  if (contact.error) done(courseRunId, "kontakt-feil");

  const verb = sessionId ? "lagret" : "lagt-til";
  done(courseRunId, notice ? `${verb}-tavle` : verb);
}

export async function cancelSessionAction(
  _previous: SessionFormState,
  formData: FormData,
): Promise<SessionFormState> {
  const { client, admin } = await requireAdmin();
  const courseRunId = text(formData, "courseRunId");
  const session = await loadSession(
    admin,
    courseRunId,
    text(formData, "sessionId"),
  );
  if (!session) {
    return { message: sessionErrorMessage("COURSE_SESSION_NOT_FOUND") };
  }

  const reason = text(formData, "reason").slice(0, 500);
  const notice = cancelNotice(session, reason);
  const { error } = await client.rpc("cancel_course_session", {
    target_session_id: session.id,
    target_reason: reason || null,
    announcement_title: notice.title,
    announcement_body: notice.body,
  });
  if (error) return { message: sessionErrorMessage(error.message) };

  done(courseRunId, "avlyst");
}
