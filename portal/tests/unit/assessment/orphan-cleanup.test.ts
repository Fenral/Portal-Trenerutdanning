import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/cron/upload-cleanup/route";
import {
  cleanupOrphanedUploads,
  selectOrphanedUploads,
} from "@/features/assessment/assignments/orphan-cleanup";

const PROFILE = "0a1b2c3d-0000-4000-8000-000000000001";
const NOW = new Date("2027-01-10T12:00:00Z");
const OLD = "2027-01-09T11:00:00Z"; // 25 timer
const FRESH = "2027-01-10T01:00:00Z"; // 11 timer

describe("selectOrphanedUploads", () => {
  it("velger bare gamle, uregistrerte filer i en deltakers mappe", () => {
    const selected = selectOrphanedUploads(
      [
        { path: `assignments/${PROFILE}/a.mp4`, createdAt: OLD },
        { path: `assignments/${PROFILE}/b.mp4`, createdAt: OLD },
        { path: `assignments/${PROFILE}/c.mp4`, createdAt: FRESH },
      ],
      new Set([`assignments/${PROFILE}/b.mp4`]),
      NOW,
    );
    expect(selected).toEqual([`assignments/${PROFILE}/a.mp4`]);
  });

  it("rører aldri noe utenfor assignments/<profil-id>/<fil>", () => {
    expect(
      selectOrphanedUploads(
        [
          { path: "content/x.pdf", createdAt: OLD },
          { path: "assignments/x.pdf", createdAt: OLD },
          { path: "assignments/ikke-en-id/x.pdf", createdAt: OLD },
          { path: `assignments/${PROFILE}/dypere/x.pdf`, createdAt: OLD },
          {
            path: `assignments/${PROFILE}/.emptyFolderPlaceholder`,
            createdAt: OLD,
          },
          { path: `demo/assignment/x.pdf`, createdAt: OLD },
        ],
        new Set(),
        NOW,
      ),
    ).toEqual([]);
  });

  it("lar filer uten kjent eller gyldig opprettelsestid stå", () => {
    expect(
      selectOrphanedUploads(
        [
          { path: `assignments/${PROFILE}/a.mp4`, createdAt: null },
          { path: `assignments/${PROFILE}/b.mp4`, createdAt: "ugyldig" },
        ],
        new Set(),
        NOW,
      ),
    ).toEqual([]);
  });

  it("grensen er nøyaktig ett døgn", () => {
    const exactly = new Date(NOW.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const almost = new Date(
      NOW.getTime() - 24 * 60 * 60 * 1000 + 1,
    ).toISOString();
    expect(
      selectOrphanedUploads(
        [
          { path: `assignments/${PROFILE}/a.mp4`, createdAt: exactly },
          { path: `assignments/${PROFILE}/b.mp4`, createdAt: almost },
        ],
        new Set(),
        NOW,
      ),
    ).toEqual([`assignments/${PROFILE}/a.mp4`]);
  });
});

function fakeClient(options: { lookupFails?: boolean } = {}) {
  const removed: string[][] = [];
  const listing: Record<string, unknown[]> = {
    assignments: [
      { name: PROFILE, id: null, created_at: null },
      { name: "ikke-en-mappe.txt", id: "f", created_at: OLD },
    ],
    [`assignments/${PROFILE}`]: [
      { name: "gammel.mp4", id: "1", created_at: OLD },
      { name: "registrert.mp4", id: "2", created_at: OLD },
      { name: "ny.mp4", id: "3", created_at: FRESH },
    ],
  };
  const client = {
    storage: {
      from: () => ({
        list: async (prefix: string) => ({
          data: listing[prefix] ?? [],
          error: null,
        }),
        remove: async (paths: string[]) => {
          removed.push(paths);
          return { data: [], error: null };
        },
      }),
    },
    from: () => ({
      select: () => ({
        in: async (_column: string, paths: string[]) =>
          options.lookupFails
            ? { data: null, error: { message: "nede" } }
            : {
                data: paths
                  .filter((path) => path.endsWith("registrert.mp4"))
                  .map((path) => ({ storage_path: path })),
                error: null,
              },
      }),
    }),
  };
  return { client: client as unknown as SupabaseClient, removed };
}

describe("cleanupOrphanedUploads", () => {
  it("sletter bare den gamle, uregistrerte fila, og logger resultatet", async () => {
    const { client, removed } = fakeClient();
    const log = vi.fn();
    const result = await cleanupOrphanedUploads(client, { now: NOW, log });
    expect(removed).toEqual([[`assignments/${PROFILE}/gammel.mp4`]]);
    expect(result).toEqual({ folders: 1, scanned: 3, deleted: 1, failed: 0 });
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("Opprydding"),
      result,
    );
  });

  it("sletter ingenting når registreringene ikke kan leses", async () => {
    const { client, removed } = fakeClient({ lookupFails: true });
    await expect(
      cleanupOrphanedUploads(client, { now: NOW, log: () => {} }),
    ).rejects.toThrow("ORPHAN_CLEANUP_LOOKUP_FAILED");
    expect(removed).toEqual([]);
  });
});

describe("cron-ruten for opprydding", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const request = (authorization?: string) =>
    new Request("https://portal.example/api/cron/upload-cleanup", {
      headers: authorization ? { authorization } : undefined,
    });

  it("krever CRON_SECRET", async () => {
    vi.stubEnv("CRON_SECRET", "riktig");
    expect((await GET(request("Bearer feil"))).status).toBe(401);
    expect((await GET(request())).status).toBe(401);
  });

  it("gjør ingenting i demomodus", async () => {
    vi.stubEnv("CRON_SECRET", "riktig");
    vi.stubEnv("DEMO_MODE", "true");
    expect((await GET(request("Bearer riktig"))).status).toBe(204);
  });
});
