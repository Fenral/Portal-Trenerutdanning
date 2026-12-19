import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  MAX_UPLOAD_BYTES,
  SIGNATURE_BYTES,
  matchesDeclaredType,
  scanUpload,
} from "@/lib/files/scan-upload";
import { isE2ETestMode } from "@/lib/supabase/environment";

/**
 * Innleveringer lastes opp rett fra nettleseren til lagringen, i biter som
 * kan gjenopptas. Serveren tar aldri imot selve fila (den kan være 1 GB),
 * men bestemmer hvor den skal ligge og kontrollerer den etterpå:
 *
 * 1. `beginAssignmentUpload` sjekker navn, type og størrelse og registrerer
 *    fila som «i karantene».
 * 2. Nettleseren laster opp til sin egen mappe (styrt av en lagringsregel).
 * 3. `finishAssignmentUpload` sjekker at det som faktisk ble lagret stemmer,
 *    og først da kan fila knyttes til en innlevering og leses av andre.
 */
export const ASSIGNMENT_BUCKET = "learning-resources";

/** Filer over denne størrelsen sendes ikke gjennom virusskanneren. */
const MAX_SCANNED_BYTES = 100 * 1024 * 1024;
const DEFAULT_MAX_UPLOAD_MB = 50;

export type UploadRejection =
  | "file_empty"
  | "file_too_large"
  | "file_type_mismatch"
  | "infected"
  | "scanner_timeout"
  | "scanner_malformed_response"
  | "scanner_unavailable"
  | "storage_unavailable"
  | "upload_abandoned"
  | "upload_missing";

export class UploadRejectedError extends Error {
  constructor(readonly code: UploadRejection) {
    super(`ASSIGNMENT_UPLOAD_REJECTED:${code}`);
  }
}

/**
 * Største tillatte fil. Styres av MAX_UPLOAD_MB fordi lagringsplanen setter
 * taket (50 MB på gratisplanen), og kan ikke overstige 1 GB.
 */
export function maxUploadBytes(): number {
  const configured = Number(process.env.MAX_UPLOAD_MB);
  const megabytes =
    Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_MAX_UPLOAD_MB;
  return Math.min(Math.floor(megabytes * 1024 * 1024), MAX_UPLOAD_BYTES);
}

function safeExtension(filename: string): string {
  const extension = filename.split(".").at(-1)?.toLocaleLowerCase("en-US");
  return extension?.replace(/[^a-z0-9]/g, "") || "bin";
}

async function markRejected(
  adminClient: SupabaseClient,
  assetId: string,
  errorCode: UploadRejection,
): Promise<void> {
  await adminClient
    .from("media_assets")
    .update({
      scan_status: "rejected",
      scan_error_code: errorCode,
      scanned_at: new Date().toISOString(),
    })
    .eq("id", assetId)
    .eq("scan_status", "quarantined");
}

type BeginInput = Readonly<{
  filename: string;
  mimeType: string;
  byteSize: number;
  /** De første bytene i fila, slik nettleseren leste dem. */
  head: Uint8Array;
}>;

type Dependencies = Readonly<{
  adminClient: SupabaseClient;
  actorProfileId: string;
}>;

export type BegunUpload = Readonly<{
  assetId: string;
  /** null i testmodus, der ingenting lagres. */
  storagePath: string | null;
}>;

/**
 * Rydder opplastinger som aldri ble fullført (siden ble lukket, nettet falt
 * ut), slik at halve filer ikke blir liggende og ta lagringsplass.
 */
async function discardAbandonedUploads(
  dependencies: Dependencies,
): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data } = await dependencies.adminClient
    .from("media_assets")
    .select("id,storage_path")
    .eq("uploaded_by", dependencies.actorProfileId)
    .eq("scan_status", "quarantined")
    .like("storage_path", "assignments/%")
    .lt("created_at", cutoff)
    .limit(20);

  const abandoned = (data ?? []) as { id: string; storage_path: string }[];
  if (abandoned.length === 0) return;

  await dependencies.adminClient.storage
    .from(ASSIGNMENT_BUCKET)
    .remove(abandoned.map((asset) => asset.storage_path));
  for (const asset of abandoned) {
    await markRejected(dependencies.adminClient, asset.id, "upload_abandoned");
  }
}

export async function beginAssignmentUpload(
  input: BeginInput,
  dependencies: Dependencies,
): Promise<BegunUpload> {
  if (!Number.isSafeInteger(input.byteSize) || input.byteSize <= 0) {
    throw new UploadRejectedError("file_empty");
  }
  if (input.byteSize > maxUploadBytes()) {
    throw new UploadRejectedError("file_too_large");
  }
  if (!matchesDeclaredType(input.filename, input.mimeType, input.head)) {
    throw new UploadRejectedError("file_type_mismatch");
  }

  const testMode = isE2ETestMode();
  if (!testMode) {
    // Opprydding skal aldri stoppe en ny innlevering.
    await discardAbandonedUploads(dependencies).catch(() => undefined);
  }
  const assetId = randomUUID();
  const storagePath = testMode
    ? `demo/assignment/${assetId}.${safeExtension(input.filename)}`
    : `assignments/${dependencies.actorProfileId}/${assetId}.${safeExtension(input.filename)}`;

  const { error } = await dependencies.adminClient.from("media_assets").insert({
    id: assetId,
    storage_path: storagePath,
    original_filename: input.filename.slice(0, 255),
    mime_type: input.mimeType,
    byte_size: input.byteSize,
    scan_status: "quarantined",
    uploaded_by: dependencies.actorProfileId,
  });

  if (error) {
    throw new Error(`ASSIGNMENT_UPLOAD_STORE_FAILED:${error.message}`);
  }

  return { assetId, storagePath: testMode ? null : storagePath };
}

type StoredAsset = Readonly<{
  id: string;
  storage_path: string;
  original_filename: string;
  mime_type: string;
  byte_size: number;
  scan_status: string;
  uploaded_by: string;
}>;

async function readStoredHead(
  adminClient: SupabaseClient,
  storagePath: string,
): Promise<Uint8Array | null> {
  const { data, error } = await adminClient.storage
    .from(ASSIGNMENT_BUCKET)
    .createSignedUrl(storagePath, 60);
  if (error || !data?.signedUrl) return null;

  const response = await fetch(data.signedUrl, {
    cache: "no-store",
    headers: { range: `bytes=0-${SIGNATURE_BYTES - 1}` },
  });
  // 206 betyr at lagringen bare sendte de bytene vi ba om. Svarer den med
  // hele fila (200), leser vi den ikke: den kan være 1 GB.
  if (response.status !== 206) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }

  return new Uint8Array(await response.arrayBuffer()).subarray(
    0,
    SIGNATURE_BYTES,
  );
}

type FinishOptions = Dependencies &
  Readonly<{
    scannerUrl?: string;
    /** Uttrykkelig valg: godta filer selv om ingen virusskanner er satt opp. */
    allowUnscanned: boolean;
  }>;

export async function finishAssignmentUpload(
  assetId: string,
  options: FinishOptions,
): Promise<Readonly<{ mediaAssetId: string }>> {
  const { adminClient } = options;
  const { data, error } = await adminClient
    .from("media_assets")
    .select(
      "id,storage_path,original_filename,mime_type,byte_size,scan_status,uploaded_by",
    )
    .eq("id", assetId)
    .maybeSingle();

  if (error || !data) throw new UploadRejectedError("upload_missing");
  const asset = data as StoredAsset;

  if (
    asset.uploaded_by !== options.actorProfileId ||
    asset.scan_status !== "quarantined"
  ) {
    throw new UploadRejectedError("upload_missing");
  }

  const reject = async (code: UploadRejection): Promise<never> => {
    if (!asset.storage_path.startsWith("demo/")) {
      await adminClient.storage
        .from(ASSIGNMENT_BUCKET)
        .remove([asset.storage_path]);
    }
    await markRejected(adminClient, asset.id, code);
    throw new UploadRejectedError(code);
  };

  if (!isE2ETestMode()) {
    const info = await adminClient.storage
      .from(ASSIGNMENT_BUCKET)
      .info(asset.storage_path);
    if (info.error || !info.data) await reject("upload_missing");

    const storedSize = Number(info.data?.size);
    if (storedSize !== Number(asset.byte_size)) await reject("file_too_large");

    const head = await readStoredHead(adminClient, asset.storage_path);
    if (!head) await reject("storage_unavailable");
    if (!matchesDeclaredType(asset.original_filename, asset.mime_type, head!)) {
      await reject("file_type_mismatch");
    }

    if (options.scannerUrl && storedSize <= MAX_SCANNED_BYTES) {
      const download = await adminClient.storage
        .from(ASSIGNMENT_BUCKET)
        .download(asset.storage_path);
      if (download.error || !download.data) await reject("storage_unavailable");

      const bytes = new Uint8Array(await download.data!.arrayBuffer());
      const scan = await scanUpload(
        {
          originalFilename: asset.original_filename,
          declaredMimeType: asset.mime_type,
          bytes,
          byteSize: bytes.byteLength,
          correlationId: asset.id,
        },
        { scannerUrl: options.scannerUrl },
      );
      if (!scan.ok) await reject(scan.errorCode);
    } else if (!options.allowUnscanned) {
      await reject("scanner_unavailable");
    }
  }

  const { data: promoted, error: cleanError } = await adminClient
    .from("media_assets")
    .update({
      scan_status: "clean",
      scan_error_code: null,
      scanned_at: new Date().toISOString(),
    })
    .eq("id", asset.id)
    .eq("scan_status", "quarantined")
    .select("id");

  if (cleanError || !promoted?.length) {
    throw new Error("ASSIGNMENT_UPLOAD_PROMOTION_FAILED");
  }

  return { mediaAssetId: asset.id };
}
