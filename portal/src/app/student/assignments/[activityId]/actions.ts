"use server";

import { revalidatePath } from "next/cache";

import { submitAssignmentVersion } from "@/features/assessment/assignments/submit";
import {
  ASSIGNMENT_BUCKET,
  UploadRejectedError,
  beginAssignmentUpload,
  finishAssignmentUpload,
} from "@/features/assessment/assignments/upload";
import { SIGNATURE_BYTES } from "@/lib/files/scan-upload";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabasePublicEnvironment } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const databaseIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type UploadNotice =
  "file-required" | "file-type" | "file-size" | "attempts" | "error";

export type BeginUploadResult =
  | Readonly<{ ok: false; notice: UploadNotice }>
  | Readonly<{
      ok: true;
      assetId: string;
      /** null i testmodus: nettleseren hopper over selve opplastingen. */
      target: Readonly<{
        endpoint: string;
        bucket: string;
        path: string;
        apiKey: string;
        accessToken: string;
      }> | null;
    }>;

export type FinishUploadResult = Readonly<
  { ok: true } | { ok: false; notice: UploadNotice }
>;

async function currentActor() {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;

  // «Meg» fra definer-RPC-en: for en kurslærer eller admin som også er
  // deltaker viser RLS mange profiler, og den første er en annen person.
  const profileResult = await client.rpc("current_profile");
  const profileRow = (
    (profileResult.data ?? []) as ReadonlyArray<{ profile_id: string }>
  )[0];
  if (profileResult.error || !profileRow) return null;
  const profile = { data: { id: profileRow.profile_id } };

  const {
    data: { session },
  } = await client.auth.getSession();

  return {
    client,
    profileId: profile.data.id as string,
    accessToken: session?.access_token ?? null,
  };
}

function noticeFor(error: unknown): UploadNotice {
  if (error instanceof UploadRejectedError) {
    if (error.code === "file_type_mismatch") return "file-type";
    if (error.code === "file_too_large") return "file-size";
    if (error.code === "file_empty") return "file-required";
    return "error";
  }
  const message = error instanceof Error ? error.message : "";
  return message.includes("assignment_deadline_passed") ||
    message.includes("ATTEMPTS_EXHAUSTED")
    ? "attempts"
    : "error";
}

export async function beginAssignmentUploadAction(input: {
  filename: string;
  mimeType: string;
  byteSize: number;
  headHex: string;
}): Promise<BeginUploadResult> {
  const actor = await currentActor();
  if (!actor) return { ok: false, notice: "error" };

  if (
    typeof input.filename !== "string" ||
    typeof input.mimeType !== "string" ||
    typeof input.byteSize !== "number" ||
    typeof input.headHex !== "string" ||
    !/^(?:[0-9a-f]{2}){0,16}$/i.test(input.headHex)
  ) {
    return { ok: false, notice: "error" };
  }

  const head = Uint8Array.from(
    (input.headHex.match(/../g) ?? []).slice(0, SIGNATURE_BYTES),
    (pair) => Number.parseInt(pair, 16),
  );

  try {
    const begun = await beginAssignmentUpload(
      {
        filename: input.filename,
        mimeType: input.mimeType,
        byteSize: input.byteSize,
        head,
      },
      {
        adminClient: createSupabaseAdminClient(),
        actorProfileId: actor.profileId,
      },
    );

    if (!begun.storagePath) {
      return { ok: true, assetId: begun.assetId, target: null };
    }
    if (!actor.accessToken) return { ok: false, notice: "error" };

    const environment = getSupabasePublicEnvironment();
    return {
      ok: true,
      assetId: begun.assetId,
      target: {
        endpoint: `${environment.url}/storage/v1/upload/resumable`,
        bucket: ASSIGNMENT_BUCKET,
        path: begun.storagePath,
        apiKey: environment.publishableKey,
        accessToken: actor.accessToken,
      },
    };
  } catch (error) {
    return { ok: false, notice: noticeFor(error) };
  }
}

/** Nytt tilgangstoken til en opplasting som varer lenger enn en time. */
export async function refreshUploadTokenAction(): Promise<string | null> {
  const actor = await currentActor();
  return actor?.accessToken ?? null;
}

export async function finishAssignmentUploadAction(input: {
  assetId: string;
  activityId: string;
  enrollmentId: string;
  note: string;
}): Promise<FinishUploadResult> {
  if (
    !databaseIdPattern.test(String(input.assetId)) ||
    !databaseIdPattern.test(String(input.activityId))
  ) {
    return { ok: false, notice: "error" };
  }

  const actor = await currentActor();
  if (!actor) return { ok: false, notice: "error" };

  try {
    const stored = await finishAssignmentUpload(input.assetId, {
      adminClient: createSupabaseAdminClient(),
      actorProfileId: actor.profileId,
      scannerUrl: process.env.CLAMAV_SCANNER_URL,
      allowUnscanned: process.env.ALLOW_UNSCANNED_UPLOADS === "true",
    });
    await submitAssignmentVersion(actor.client, {
      activityId: input.activityId,
      enrollmentId: String(input.enrollmentId),
      mediaAssetId: stored.mediaAssetId,
      note: String(input.note ?? "").trim(),
    });
  } catch (error) {
    return { ok: false, notice: noticeFor(error) };
  }

  revalidatePath(`/student/assignments/${input.activityId}`);
  revalidatePath("/student");
  return { ok: true };
}
