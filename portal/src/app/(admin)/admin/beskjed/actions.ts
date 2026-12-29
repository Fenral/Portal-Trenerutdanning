"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  INPUT_ERROR_TEXT,
  parseAnnouncementInput,
  parseContactInfo,
  senderName,
} from "@/features/announcements/announcements";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type BroadcastState = Readonly<{
  message: string | null;
  /** Det som var skrevet, så ingenting går tapt ved en feil. */
  values: Readonly<Record<string, string>>;
}>;

const FIELDS = [
  "title",
  "body",
  "linkUrl",
  "visibleUntil",
  "contactInfo",
] as const;

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Samme beskjed på tavla til alle kursene som er huket av. Radene lagres i én
 * setning, så enten får alle kursene beskjeden eller ingen.
 */
export async function postToCoursesAction(
  _previous: BroadcastState,
  formData: FormData,
): Promise<BroadcastState> {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user || !(await isAdministrator(user.id, createSupabaseAdminClient()))) {
    notFound();
  }

  const values = Object.fromEntries(
    FIELDS.map((name) => [name, text(formData, name)]),
  );
  const fail = (message: string): BroadcastState => ({ message, values });

  const courseRunIds = [
    ...new Set(
      formData
        .getAll("kurs")
        .filter((id): id is string => z.guid().safeParse(id).success),
    ),
  ];
  if (courseRunIds.length === 0) return fail("Huk av minst ett kurs.");
  const parsed = parseAnnouncementInput(values);
  if (!parsed.ok) return fail(INPUT_ERROR_TEXT[parsed.error]);
  const email = formData.get("email") === "on";
  const contactInfo = email ? parseContactInfo(values.contactInfo) : null;
  if (email && !contactInfo) return fail(INPUT_ERROR_TEXT["contact-missing"]);

  const profileResult = await client.rpc("current_profile");
  const profile = (
    (profileResult.data ?? []) as ReadonlyArray<{
      profile_id: string;
      display_name: string;
    }>
  )[0];
  if (!profile) return fail("Beskjeden kunne ikke sendes. Prøv igjen.");

  const { error } = await client.from("course_announcements").insert(
    courseRunIds.map((courseRunId) => ({
      course_run_id: courseRunId,
      author_profile_id: profile.profile_id,
      author_name: senderName("shared", profile.display_name, "administrator"),
      title: parsed.value.title,
      body: parsed.value.body,
      link_url: parsed.value.linkUrl,
      visible_until: parsed.value.visibleUntil,
      ...(contactInfo ? { contact_info: contactInfo } : {}),
    })),
  );
  if (error) return fail("Beskjeden kunne ikke sendes. Prøv igjen.");

  revalidatePath("/student", "layout");
  redirect(
    `/admin/beskjed?sendt=${courseRunIds.length}${email ? "&epost=1" : ""}`,
  );
}
