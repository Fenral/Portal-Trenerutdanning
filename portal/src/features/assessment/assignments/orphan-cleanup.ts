import type { SupabaseClient } from "@supabase/supabase-js";

import { ASSIGNMENT_BUCKET } from "./upload";

/**
 * Rydder filer i innleveringsmappene som aldri ble registrert.
 *
 * Deltakerne kan laste opp rett til `assignments/<egen profil>/` (opptil
 * 1 GB). En vanlig opplasting registreres i media_assets før fila sendes, så
 * en fil uten rad der er enten lastet opp utenom portalen eller rest etter en
 * rad som er borte. Slike filer slettes etter et døgn. Filer med rad, også
 * de som står i karantene, røres ikke: dem rydder upload.ts selv.
 */

export const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000;
const ROOT = "assignments";
const PROFILE_FOLDER = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type StoredObject = Readonly<{ path: string; createdAt: string | null }>;

/**
 * Hvilke filer som skal slettes. Ren funksjon, så reglene kan testes:
 * bare `assignments/<profil-id>/<fil>`, bare eldre enn minAgeMs, bare uten
 * registrering, og aldri en fil uten kjent opprettelsestid.
 */
export function selectOrphanedUploads(
  objects: readonly StoredObject[],
  registeredPaths: ReadonlySet<string>,
  now: Date,
  minAgeMs: number = ORPHAN_MIN_AGE_MS,
): string[] {
  const cutoff = now.getTime() - minAgeMs;
  return objects
    .filter((object) => {
      const parts = object.path.split("/");
      if (parts.length !== 3) return false;
      const [root, folder, name] = parts;
      if (root !== ROOT || !PROFILE_FOLDER.test(folder) || !name) return false;
      if (name.startsWith(".")) return false;
      if (!object.createdAt) return false;
      const created = Date.parse(object.createdAt);
      if (!Number.isFinite(created) || created > cutoff) return false;
      return !registeredPaths.has(object.path);
    })
    .map((object) => object.path);
}

export type CleanupResult = Readonly<{
  folders: number;
  scanned: number;
  deleted: number;
  failed: number;
}>;

type CleanupOptions = Readonly<{
  now?: Date;
  /** Mapper (deltakere) som gås gjennom per kjøring. */
  maxFolders?: number;
  /** Filer som slettes per kall til lagringen. */
  batchSize?: number;
  log?: (message: string, details: Record<string, unknown>) => void;
}>;

const PAGE = 1000;

async function listAll(
  adminClient: SupabaseClient,
  prefix: string,
  limit: number,
) {
  const entries: {
    name: string;
    id: string | null;
    created_at: string | null;
  }[] = [];
  for (let offset = 0; entries.length < limit; offset += PAGE) {
    const { data, error } = await adminClient.storage
      .from(ASSIGNMENT_BUCKET)
      .list(prefix, {
        limit: PAGE,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
    if (error) throw new Error(`ORPHAN_CLEANUP_LIST_FAILED:${error.message}`);
    entries.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  return entries.slice(0, limit);
}

async function registeredAmong(
  adminClient: SupabaseClient,
  paths: readonly string[],
): Promise<Set<string>> {
  const registered = new Set<string>();
  for (let index = 0; index < paths.length; index += 100) {
    const chunk = paths.slice(index, index + 100);
    const { data, error } = await adminClient
      .from("media_assets")
      .select("storage_path")
      .in("storage_path", chunk);
    // Kan vi ikke se registreringene, sletter vi ingenting.
    if (error) throw new Error(`ORPHAN_CLEANUP_LOOKUP_FAILED:${error.message}`);
    for (const row of (data ?? []) as { storage_path: string }[]) {
      registered.add(row.storage_path);
    }
  }
  return registered;
}

export async function cleanupOrphanedUploads(
  adminClient: SupabaseClient,
  options: CleanupOptions = {},
): Promise<CleanupResult> {
  const now = options.now ?? new Date();
  const batchSize = options.batchSize ?? 100;
  const log =
    options.log ??
    ((message, details) =>
      console.info(JSON.stringify({ message, ...details })));

  const folders = (await listAll(adminClient, ROOT, options.maxFolders ?? 500))
    .filter((entry) => entry.id === null && PROFILE_FOLDER.test(entry.name))
    .map((entry) => entry.name);

  let scanned = 0;
  let deleted = 0;
  let failed = 0;

  for (const folder of folders) {
    const files = await listAll(adminClient, `${ROOT}/${folder}`, 5000);
    const objects: StoredObject[] = files
      .filter((file) => file.id !== null)
      .map((file) => ({
        path: `${ROOT}/${folder}/${file.name}`,
        createdAt: file.created_at,
      }));
    scanned += objects.length;

    // Bare filer som er gamle nok trenger oppslag i media_assets.
    const oldEnough = selectOrphanedUploads(objects, new Set(), now);
    if (oldEnough.length === 0) continue;
    const orphaned = selectOrphanedUploads(
      objects,
      await registeredAmong(adminClient, oldEnough),
      now,
    );

    for (let index = 0; index < orphaned.length; index += batchSize) {
      const batch = orphaned.slice(index, index + batchSize);
      const { error } = await adminClient.storage
        .from(ASSIGNMENT_BUCKET)
        .remove(batch);
      if (error) {
        failed += batch.length;
        log("Opprydding av uregistrerte filer feilet", {
          folder,
          count: batch.length,
          error: error.message,
        });
      } else {
        deleted += batch.length;
      }
    }
  }

  const result = { folders: folders.length, scanned, deleted, failed };
  log("Opprydding av uregistrerte innleveringsfiler", result);
  return result;
}
