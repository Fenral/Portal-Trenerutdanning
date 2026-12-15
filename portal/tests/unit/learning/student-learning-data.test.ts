import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { loadStudentLearningPath } from "@/features/learning/student-learning-data";

type Row = Record<string, unknown>;

/** Minimal Supabase-stub med ærlige eq/in-filtre, limit og maybeSingle. */
function fakeClient(tables: Record<string, Row[]>): SupabaseClient {
  const builder = (data: Row[]) => ({
    select: () => builder(data),
    eq: (column: string, value: unknown) =>
      builder(data.filter((row) => row[column] === value)),
    in: (column: string, values: readonly unknown[]) =>
      builder(data.filter((row) => values.includes(row[column]))),
    order: () => builder(data),
    limit: (count: number) => builder(data.slice(0, count)),
    maybeSingle: () => Promise.resolve({ data: data[0] ?? null, error: null }),
    then: (
      resolve: (result: { data: Row[]; error: null }) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve({ data, error: null }).then(resolve, reject),
  });
  return {
    from: (table: string) => builder(tables[table] ?? []),
    // Loaderen spør «hvem er jeg?» før den filtrerer påmeldinger på profil.
    rpc: (name: string) =>
      Promise.resolve(
        name === "current_profile"
          ? {
              data: [{ profile_id: "prof-1", display_name: "Test Student" }],
              error: null,
            }
          : { data: [], error: null },
      ),
  } as unknown as SupabaseClient;
}

/**
 * To obligatoriske arbeidskrav i rekkefølge. `a1` er det som får ulike vedtak
 * i testene under; `a2` er fasiten for «hva er egentlig studentens neste steg».
 */
function tables(
  submissions: Readonly<{
    assignments?: Row[];
    practice?: Row[];
    completions?: Row[];
  }> = {},
): Record<string, Row[]> {
  return {
    enrollments: [
      {
        id: "enr-1",
        course_run_id: "run-1",
        profile_id: "prof-1",
        status: "active",
      },
    ],
    course_runs: [{ id: "run-1", title: "Trener 1", start_year: 2026 }],
    learning_paths: [
      {
        id: "path-1",
        course_run_id: "run-1",
        title: "Trener 1 – løpet",
        status: "published",
      },
    ],
    modules: [
      {
        id: "mod-1",
        learning_path_id: "path-1",
        title: "Modul 1",
        description: null,
        sort_order: 1,
      },
    ],
    activities: [
      {
        id: "a1",
        module_id: "mod-1",
        learning_path_id: "path-1",
        title: "Refleksjonsnotat",
        description: null,
        activity_type: "assignment",
        completion_mode: "submission_approved",
        content_item_id: null,
        required: true,
        weight: 1,
        sort_order: 1,
      },
      {
        id: "a2",
        module_id: "mod-1",
        learning_path_id: "path-1",
        title: "Praksisrapport",
        description: null,
        activity_type: "assignment",
        completion_mode: "submission_approved",
        content_item_id: null,
        required: true,
        weight: 1,
        sort_order: 2,
      },
    ],
    activity_prerequisites: [],
    activity_completions: submissions.completions ?? [],
    enrollment_progress: [],
    course_content_bindings: [],
    assignment_submissions: submissions.assignments ?? [],
    practice_submissions: submissions.practice ?? [],
  };
}

describe("loadStudentLearningPath – STU-01", () => {
  it("bærer «submitted» til flaten, så aktiviteten kan vises som «Til vurdering»", async () => {
    const path = await loadStudentLearningPath(
      fakeClient(
        tables({
          assignments: [
            {
              enrollment_id: "enr-1",
              activity_id: "a1",
              status: "submitted",
              current_version_number: 1,
            },
          ],
        }),
      ),
    );

    expect(path?.activities.find((a) => a.id === "a1")?.submissionState).toBe(
      "submitted",
    );
  });

  it("anbefaler aldri et arbeidskrav som ligger til vurdering hos læreren", async () => {
    const path = await loadStudentLearningPath(
      fakeClient(
        tables({
          assignments: [
            {
              enrollment_id: "enr-1",
              activity_id: "a1",
              status: "submitted",
              current_version_number: 1,
            },
          ],
        }),
      ),
    );

    expect(path?.nextActivity?.id).toBe("a2");
  });

  it("anbefaler heller ikke innsendt praksis — samme situasjon, annen tabell", async () => {
    const path = await loadStudentLearningPath(
      fakeClient(
        tables({
          practice: [
            {
              enrollment_id: "enr-1",
              activity_id: "a1",
              status: "submitted",
              version_number: 1,
            },
          ],
        }),
      ),
    );

    expect(path?.activities.find((a) => a.id === "a1")?.submissionState).toBe(
      "submitted",
    );
    expect(path?.nextActivity?.id).toBe("a2");
  });

  it("anbefaler ikke et godkjent arbeidskrav som mangler fullføringsrad", async () => {
    // Vedtaket er «ferdig» selv om activity_completions ikke er skrevet.
    // Uten den delte rangstigen slapp denne gjennom som «neste steg», og
    // studenten ble sendt tilbake til noe læreren allerede har godkjent.
    const path = await loadStudentLearningPath(
      fakeClient(
        tables({
          assignments: [
            {
              enrollment_id: "enr-1",
              activity_id: "a1",
              status: "approved",
              current_version_number: 1,
            },
          ],
        }),
      ),
    );

    expect(path?.nextActivity?.id).toBe("a2");
  });

  it("anbefaler ikke godkjent praksis — «approved_manual» er samme vedtak", async () => {
    const path = await loadStudentLearningPath(
      fakeClient(
        tables({
          practice: [
            {
              enrollment_id: "enr-1",
              activity_id: "a1",
              status: "approved_manual",
              version_number: 1,
            },
          ],
        }),
      ),
    );

    expect(path?.nextActivity?.id).toBe("a2");
  });

  it("anbefaler arbeidskravet igjen når læreren har bedt om utbedring", async () => {
    // Her ligger ballen faktisk hos studenten; å hoppe over ville skjult
    // det eneste som venter på hen.
    const path = await loadStudentLearningPath(
      fakeClient(
        tables({
          assignments: [
            {
              enrollment_id: "enr-1",
              activity_id: "a1",
              status: "revision_required",
              current_version_number: 1,
            },
          ],
        }),
      ),
    );

    expect(path?.nextActivity?.id).toBe("a1");
  });
});
