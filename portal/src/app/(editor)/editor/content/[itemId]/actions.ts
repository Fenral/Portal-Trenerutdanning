"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { getContentManagerIdentity } from "@/features/access/require-content-manager";
import {
  captionAssetsBlockReason,
  planPublication,
  publishBlockReason,
} from "@/features/content/publish-content";
import {
  updateDraftDocument,
  type VideoAccessibilityUpdate,
} from "@/features/content/update-draft";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const IdSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const CourseIdsSchema = z.array(IdSchema).max(100);

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * UU-01: tilgjengelighetsfeltene per videoblokk i redigeringsskjemaet.
 * Skjemaet markerer hver videoblokk med `video-<index>-present`, så en blokk
 * med alle kontroller avhuket fortsatt registreres.
 */
function videoUpdatesFrom(formData: FormData): VideoAccessibilityUpdate[] {
  const indices = new Set<number>();
  for (const key of formData.keys()) {
    const match = /^video-(\d{1,3})-present$/.exec(key);
    if (match) indices.add(Number(match[1]));
  }

  return [...indices].map((index) => {
    const captions = textValue(formData, `video-${index}-captions`);
    return {
      blockIndex: index,
      captionsAssetId: IdSchema.safeParse(captions).success ? captions : null,
      captionsConfirmedAtProvider:
        formData.get(`video-${index}-captions-confirmed`) === "on",
      hasAudio: formData.get(`video-${index}-silent`) !== "on",
      transcript: textValue(formData, `video-${index}-transcript`) || null,
    };
  });
}

async function requireContentManager() {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();
  const identity = user
    ? await getContentManagerIdentity(user.id, adminClient)
    : null;

  if (!user || !identity) {
    notFound();
  }

  return { serverClient, identity };
}

export async function saveContentDraftAction(
  rawItemId: string,
  formData: FormData,
): Promise<never> {
  const itemId = IdSchema.parse(rawItemId);
  const { serverClient, identity } = await requireContentManager();
  const { data: draft, error: draftError } = await serverClient
    .from("content_revisions")
    .select("document")
    .eq("content_item_id", itemId)
    .eq("status", "draft")
    .maybeSingle();

  if (draftError || !draft) {
    redirect(`/editor/content/${itemId}?error=save`);
  }

  let nextDocument;
  try {
    nextDocument = updateDraftDocument({
      currentDocument: draft.document,
      heading: textValue(formData, "heading"),
      introduction: textValue(formData, "introduction"),
      format:
        textValue(formData, "format") === "scroll_story"
          ? "scroll_story"
          : "short_page",
      videoUpdates: videoUpdatesFrom(formData),
    });
  } catch {
    redirect(`/editor/content/${itemId}?error=invalid-draft`);
  }

  const { error } = await serverClient.rpc("save_content_draft", {
    target_content_item_id: itemId,
    actor_profile_id: identity.profileId,
    next_document: nextDocument,
    save_note: "Oppdatert fra redaktørflaten",
  });

  if (error) {
    redirect(`/editor/content/${itemId}?error=save`);
  }

  revalidatePath("/editor/content");
  revalidatePath(`/editor/content/${itemId}`);
  redirect(`/editor/content/${itemId}?saved=1`);
}

export async function setResourceSessionAction(
  rawItemId: string,
  rawResourceId: string,
  formData: FormData,
): Promise<never> {
  const itemId = IdSchema.parse(rawItemId);
  const resourceId = IdSchema.parse(rawResourceId);
  const { serverClient, identity } = await requireContentManager();
  const sessionValue = textValue(formData, "course-session-id");
  const courseSessionId = sessionValue ? IdSchema.parse(sessionValue) : null;

  const { error } = await serverClient.rpc("set_resource_session", {
    target_resource_item_id: resourceId,
    actor_profile_id: identity.profileId,
    target_course_session_id: courseSessionId,
  });

  if (error) {
    redirect(`/editor/content/${itemId}?error=session`);
  }

  revalidatePath(`/editor/content/${itemId}`);
  revalidatePath("/student/sessions");
  redirect(`/editor/content/${itemId}?session-saved=1`);
}

export async function publishContentAction(
  rawItemId: string,
  formData: FormData,
): Promise<never> {
  const itemId = IdSchema.parse(rawItemId);
  const { serverClient, identity } = await requireContentManager();
  const { data: revisions, error: revisionError } = await serverClient
    .from("content_revisions")
    .select("revision_number,status,document")
    .eq("content_item_id", itemId);

  if (revisionError) {
    redirect(`/editor/content/${itemId}?error=publish`);
  }

  const currentRevision = (revisions ?? []).find(
    (revision) => revision.status === "published",
  )?.revision_number;
  const hasDraft = (revisions ?? []).some(
    (revision) => revision.status === "draft",
  );
  const changeNote = textValue(formData, "change-note");

  // UU-01: publiseringsporten. Schemaet alene stopper ingenting — RPC-en
  // kopierer kladden som den er. Uten denne kontrollen kunne en obligatorisk
  // video uten teksting publiseres, og først bli oppdaget som en sidefeil hos
  // studenten. Kladden får fortsatt ligge og rettes; det er publiseringen som
  // avvises.
  const draft = (revisions ?? []).find(
    (revision) => revision.status === "draft",
  );
  if (draft) {
    const blockReason =
      publishBlockReason(draft.document) ??
      // P1: teksting må peke på en faktisk, ren VTT-fil — ikke bare en UUID.
      (await captionAssetsBlockReason(serverClient, draft.document));
    if (blockReason) {
      redirect(
        `/editor/content/${itemId}?error=document&melding=${encodeURIComponent(blockReason)}`,
      );
    }
  }

  try {
    planPublication({
      currentRevision: currentRevision ?? null,
      changeNote,
      hasDraft,
    });
  } catch {
    redirect(`/editor/content/${itemId}?error=change-note`);
  }

  const courseRunIds = CourseIdsSchema.parse(
    formData
      .getAll("course-run-id")
      .filter((value) => typeof value === "string"),
  );
  const { error } = await serverClient.rpc("publish_content_and_rebind", {
    target_content_item_id: itemId,
    actor_profile_id: identity.profileId,
    publication_note: changeNote,
    target_course_run_ids: courseRunIds,
  });

  if (error) {
    redirect(`/editor/content/${itemId}?error=publish`);
  }

  revalidatePath("/editor/content");
  revalidatePath(`/editor/content/${itemId}`);
  revalidatePath("/student");
  revalidatePath(`/student/content/${itemId}`);
  redirect(`/editor/content/${itemId}?published=1`);
}
