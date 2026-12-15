import type { SupabaseClient } from "@supabase/supabase-js";

import { ContentDocument } from "./document-schema";

export type PublicationPlanInput = Readonly<{
  currentRevision: number | null;
  changeNote: string;
  hasDraft: boolean;
}>;

export type PublicationPlan = Readonly<{
  nextRevision: number;
  supersedeRevision: number | null;
  changeNote: string;
}>;

export function planPublication(input: PublicationPlanInput): PublicationPlan {
  if (!input.hasDraft) {
    throw new Error("Ingen kladd å publisere");
  }

  const changeNote = input.changeNote.trim();
  if (changeNote.length < 3) {
    throw new Error("Endringsnotat er påkrevd");
  }

  return {
    nextRevision: (input.currentRevision ?? 0) + 1,
    supersedeRevision: input.currentRevision,
    changeNote,
  };
}

/**
 * Publiseringsporten (UU-01). Schemaet alene stopper ingenting: RPC-en som
 * publiserer kopierer kladden slik den ligger. Uten denne kontrollen kunne en
 * obligatorisk video uten teksting bli publisert, og først dukke opp som en
 * sidefeil hos studenten.
 *
 * Returnerer null når kladden kan publiseres, ellers den første forståelige
 * feilmeldingen. Kladden avvises ikke — det er publiseringen som stoppes, så
 * redaktøren kan rette og prøve igjen.
 */
export function publishBlockReason(document: unknown): string | null {
  const parsed = ContentDocument.safeParse(document);
  if (parsed.success) return null;

  // Våre egne meldinger foran zods: de er de eneste redaktøren har en
  // kontroll for å rette, og de skal ikke skygges av en tidligere schema-feil.
  const issue =
    parsed.error.issues.find((candidate) => candidate.code === "custom") ??
    parsed.error.issues[0];
  // Kun våre egne (norske) valideringsmeldinger vises rått. Zods standard-
  // meldinger er engelske («Too big: expected string …»); repoet setter ingen
  // zod-locale, så de må erstattes med en norsk generisk melding.
  if (issue?.code === "custom" && issue.message) {
    return issue.message;
  }
  return "Kladden har innhold som ikke kan publiseres. Kontroller blokkene i kladden.";
}

/**
 * P1 (UU-01): captionsAssetId valideres ellers kun som UUID-format. Uten
 * dette oppslaget kunne en kurs-PDF eller en oppdiktet id passere porten, og
 * studenten fått en «tekstet» video der sporet svarer 404. Databasens
 * publiseringsport håndhever det samme; denne gir redaktøren en presis
 * melding før publiseringen forsøkes.
 */
export async function captionAssetsBlockReason(
  client: SupabaseClient,
  document: unknown,
): Promise<string | null> {
  const parsed = ContentDocument.safeParse(document);
  if (!parsed.success) return null; // schemaporten tar denne først.

  const captionIds = parsed.data.blocks.flatMap((block) =>
    block.type === "video" &&
    block.provider === "uploaded" &&
    block.captionsAssetId
      ? [block.captionsAssetId]
      : [],
  );
  if (captionIds.length === 0) return null;

  const result = await client
    .from("media_assets")
    .select("id,mime_type,scan_status")
    .in("id", captionIds);
  if (result.error) {
    return "Fikk ikke kontrollert tekstingfilene. Prøv igjen.";
  }

  const assetById = new Map(
    (result.data ?? []).map((asset) => [asset.id as string, asset]),
  );
  for (const id of captionIds) {
    const asset = assetById.get(id);
    if (!asset) {
      return "Tekstingen peker på en fil som ikke finnes.";
    }
    if (asset.mime_type !== "text/vtt") {
      return "Tekstingen må være en VTT-fil (text/vtt).";
    }
    if (asset.scan_status !== "clean") {
      return "Tekstingfilen er ikke ferdig viruskontrollert.";
    }
  }
  return null;
}
