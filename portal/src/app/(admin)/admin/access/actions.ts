"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const pagePath = "/admin/access";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function finish(notice: string): never {
  revalidatePath(pagePath);
  redirect(`${pagePath}?notice=${notice}`);
}

const grantNotices: Readonly<Record<string, string>> = {
  ROLE_GRANT_FORBIDDEN: "grant-forbidden",
  ROLE_GRANT_UNSUPPORTED_ROLE: "grant-role",
  ROLE_GRANT_COURSE_NOT_FOUND: "grant-course",
  ROLE_GRANT_PROFILE_INVALID: "grant-profile",
};

export async function grantCourseRoleAction(
  formData: FormData,
): Promise<never> {
  const profileId = textValue(formData, "profileId");
  const courseRunId = textValue(formData, "courseRunId");
  const role = textValue(formData, "role");

  if (!profileId || !courseRunId || !role) finish("grant-incomplete");

  const client = await createSupabaseServerClient();
  const { error } = await client.rpc("grant_course_role", {
    target_profile_id: profileId,
    target_course_run_id: courseRunId,
    target_role: role,
  });

  if (error) finish(grantNotices[error.message] ?? "grant-error");
  finish("grant-ok");
}

export async function revokeCourseRoleAction(
  formData: FormData,
): Promise<never> {
  // WCAG 3.3.4: å fjerne en tilgang bekreftes eksplisitt, validert på server.
  if (textValue(formData, "confirm") !== "yes") finish("revoke-confirm");

  const assignmentId = textValue(formData, "assignmentId");
  if (!assignmentId) finish("revoke-error");

  const client = await createSupabaseServerClient();
  const { error } = await client.rpc("revoke_course_role", {
    assignment_id: assignmentId,
  });

  if (error) finish("revoke-error");
  finish("revoke-ok");
}
