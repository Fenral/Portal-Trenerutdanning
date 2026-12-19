"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isAdministrator } from "@/features/access/require-administrator";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE = "/admin/kurssteder";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function coordinate(value: string): number | null {
  if (!value) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

const locationSchema = z
  .object({
    courseRunId: z.guid(),
    address: z.string().max(200),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
  })
  .refine((value) => (value.lat === null) === (value.lng === null));

export async function saveCourseLocationAction(
  formData: FormData,
): Promise<never> {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    redirect(`${PAGE}?notice=location-denied`);
  }

  const parsed = locationSchema.safeParse({
    courseRunId: textValue(formData, "courseRunId"),
    address: textValue(formData, "address"),
    lat: coordinate(textValue(formData, "lat")),
    lng: coordinate(textValue(formData, "lng")),
  });

  if (!parsed.success) {
    redirect(`${PAGE}?notice=location-invalid`);
  }

  const { courseRunId, address, lat, lng } = parsed.data;
  const { error } = await adminClient
    .from("course_runs")
    .update({
      location_address: address || null,
      location_lat: lat,
      location_lng: lng,
    })
    .eq("id", courseRunId);

  if (error) {
    redirect(`${PAGE}?notice=location-error`);
  }

  revalidatePath(PAGE);
  redirect(`${PAGE}?notice=location-saved&kurs=${courseRunId}`);
}
