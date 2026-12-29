"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  parseAnnouncementInput,
  parseContactInfo,
  senderName,
} from "./announcements";

/**
 * Skriving på tavla. Tilgangen avgjøres av RLS i databasen (kurslærer eller
 * kursleder på kurset, eller administrator); her ligger bare skjemaet og
 * veien tilbake.
 */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Bare tavlesidene våre er lovlige returadresser (lærerens med ?kurs=). */
function safeReturn(path: string): string {
  return /^\/teacher\/tavle(\?kurs=[0-9a-f-]{36})?$/i.test(path) ||
    /^\/admin\/courses\/[\w-]+\/tavle$/.test(path)
    ? path
    : "/teacher/tavle";
}

function back(path: string, notice: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}notice=${notice}`);
}

function refresh(returnPath: string) {
  revalidatePath(returnPath.split("?")[0]);
  revalidatePath("/student");
  revalidatePath("/student/tavle");
}

async function author(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
) {
  const result = await client.rpc("current_profile");
  if (result.error) throw new Error(result.error.message);
  const profile = (
    (result.data ?? []) as ReadonlyArray<{
      profile_id: string;
      display_name: string;
    }>
  )[0];
  return profile ?? null;
}

async function unpinOthers(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  courseRunId: string,
  keepId: string | null,
) {
  let query = client
    .from("course_announcements")
    .update({ pinned: false })
    .eq("course_run_id", courseRunId)
    .eq("pinned", true);
  if (keepId) query = query.neq("id", keepId);
  const { error } = await query;
  if (error) throw new Error(error.message);
}

export async function createAnnouncementAction(
  formData: FormData,
): Promise<never> {
  const returnPath = safeReturn(text(formData, "returnPath"));
  const courseRunId = text(formData, "courseRunId");
  const roleLabel =
    text(formData, "roleLabel") === "admin" ? "administrator" : "kurslærer";
  const parsed = parseAnnouncementInput({
    title: text(formData, "title"),
    body: text(formData, "body"),
    linkUrl: text(formData, "linkUrl"),
    visibleUntil: text(formData, "visibleUntil"),
    pinned: text(formData, "pinned"),
  });
  if (!parsed.ok) back(returnPath, parsed.error);
  // Med kontaktinfo går beskjeden også på e-post (utløst i databasen).
  const contactInfo =
    roleLabel === "kurslærer"
      ? parseContactInfo(text(formData, "contactInfo"))
      : null;
  if (roleLabel === "kurslærer" && !contactInfo) {
    back(returnPath, "contact-missing");
  }

  const client = await createSupabaseServerClient();
  const profile = await author(client);
  if (!profile || !courseRunId) back(returnPath, "forbidden");

  if (parsed.value.pinned) await unpinOthers(client, courseRunId, null);
  const { error } = await client.from("course_announcements").insert({
    course_run_id: courseRunId,
    author_profile_id: profile.profile_id,
    author_name: senderName(
      text(formData, "sender"),
      profile.display_name,
      roleLabel,
    ),
    title: parsed.value.title,
    body: parsed.value.body,
    link_url: parsed.value.linkUrl,
    pinned: parsed.value.pinned,
    visible_until: parsed.value.visibleUntil,
    // Bare med når den er satt, så administrators tavle virker som før.
    ...(contactInfo ? { contact_info: contactInfo } : {}),
  });
  if (error) back(returnPath, "save-error");

  refresh(returnPath);
  back(returnPath, contactInfo ? "posted-email" : "posted");
}

export async function updateAnnouncementAction(
  formData: FormData,
): Promise<never> {
  const returnPath = safeReturn(text(formData, "returnPath"));
  const id = text(formData, "id");
  const courseRunId = text(formData, "courseRunId");
  const parsed = parseAnnouncementInput({
    title: text(formData, "title"),
    body: text(formData, "body"),
    linkUrl: text(formData, "linkUrl"),
    visibleUntil: text(formData, "visibleUntil"),
    pinned: text(formData, "pinned"),
  });
  if (!parsed.ok) back(returnPath, parsed.error);

  const client = await createSupabaseServerClient();
  if (parsed.value.pinned) await unpinOthers(client, courseRunId, id);
  const { data, error } = await client
    .from("course_announcements")
    .update({
      title: parsed.value.title,
      body: parsed.value.body,
      link_url: parsed.value.linkUrl,
      pinned: parsed.value.pinned,
      visible_until: parsed.value.visibleUntil,
    })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) back(returnPath, "save-error");

  refresh(returnPath);
  back(returnPath, "updated");
}

export async function togglePinAction(formData: FormData): Promise<never> {
  const returnPath = safeReturn(text(formData, "returnPath"));
  const id = text(formData, "id");
  const courseRunId = text(formData, "courseRunId");
  const pin = text(formData, "pin") === "true";

  const client = await createSupabaseServerClient();
  if (pin) await unpinOthers(client, courseRunId, id);
  const { data, error } = await client
    .from("course_announcements")
    .update({ pinned: pin })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) back(returnPath, "save-error");

  refresh(returnPath);
  back(returnPath, pin ? "pinned" : "unpinned");
}

export async function deleteAnnouncementAction(
  formData: FormData,
): Promise<never> {
  const returnPath = safeReturn(text(formData, "returnPath"));
  const id = text(formData, "id");

  const client = await createSupabaseServerClient();
  const { data, error } = await client
    .from("course_announcements")
    .delete()
    .eq("id", id)
    .select("id");
  if (error || !data?.length) back(returnPath, "save-error");

  refresh(returnPath);
  back(returnPath, "deleted");
}
