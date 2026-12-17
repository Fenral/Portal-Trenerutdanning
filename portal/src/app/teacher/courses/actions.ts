"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  TEACHER_RUN_COOKIE,
  resolveTeacherCourseRuns,
} from "@/features/access/teacher-course";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Setter hvilken kursgjennomføring lærerflatene skal vise. Verdien godtas kun
 * hvis læreren faktisk har rolle på kjøringen — cookien er et valg, ikke en
 * tilgang.
 */
export async function selectTeacherRun(formData: FormData): Promise<void> {
  const courseRunId = String(formData.get("courseRunId") ?? "");
  const client = await createSupabaseServerClient();
  const access = await resolveTeacherCourseRuns(client);

  if (!access.isTeacher || !access.runs.some((run) => run.id === courseRunId)) {
    redirect("/teacher/courses");
  }

  const store = await cookies();
  store.set(TEACHER_RUN_COOKIE, courseRunId, {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 180,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  redirect("/teacher");
}
