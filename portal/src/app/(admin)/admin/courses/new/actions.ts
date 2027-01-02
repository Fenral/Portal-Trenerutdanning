"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  createCourseFromDraft,
  parseCourseDraft,
} from "@/features/courses/create-from-draft";
import { loadLocationRegister } from "@/features/locations/register";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CreateCourseState = Readonly<{ message: string | null }>;

/**
 * Oppretter kurset fra skjemaets utkast. Ved feil returneres en melding, og
 * skjemaet beholder alt admin har fylt inn.
 */
export async function createCourseRunAction(
  _previous: CreateCourseState,
  formData: FormData,
): Promise<CreateCourseState> {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  const draft = parseCourseDraft(formData.get("course"));
  if (!draft) {
    return { message: "Skjemaet kunne ikke leses. Last siden på nytt." };
  }

  const result = await createCourseFromDraft(
    draft,
    { server: serverClient, admin: adminClient },
    await loadLocationRegister(adminClient),
  );
  if (!result.ok) return { message: result.message };

  revalidatePath("/admin/courses");
  redirect(
    `/admin/courses/${result.courseRunId}?notice=${
      !result.teachersGranted
        ? "teachers-missing"
        : !result.materialCopied
          ? "material-missing"
          : result.learningPath === "copied"
            ? "created-with-path"
            : result.learningPath === "missing"
              ? "path-missing"
              : "created"
    }`,
  );
}
