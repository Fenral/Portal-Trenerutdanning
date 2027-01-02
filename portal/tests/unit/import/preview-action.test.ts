import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Forhåndsvisningen og lagringen må slå opp på SAMME grunnlag.
 * `commit_checkin_import` matcher profiler globalt på `normalized_email`
 * (profiles_email_unique). Ser forhåndsvisningen bare kursets egne deltakere,
 * vises en person som finnes fra et annet kurs som «Ny» — og lagringen
 * overskriver i stedet navn/klubb på en eksisterende profil uten at noen ble
 * varslet. Dette er beviset på at oppslaget faktisk er globalt; planleggerens
 * egne tester dekker bare det den får utlevert.
 */

type QueryRecord = {
  table: string;
  columns?: string;
  orFilter?: string;
  inColumn?: string;
  inValues?: readonly string[];
};

const queries: QueryRecord[] = [];

const globalProfile = {
  id: "profile-kari",
  display_name: "Kari Nordmann",
  normalized_email: "kari@klubb.no",
  club_name: "Losby GK",
  birth_year: 1990,
};

const RUN_ID = "b1010000-0000-0000-0000-000000000002";
let courseArrangement: string | null = null;
let courseCode = "T1";
/** Profilene som har nivået under, med diplom eller fra før portalen. */
let diplomas: readonly string[] = [];
let beforePortal: readonly string[] = [];

function reply(query: QueryRecord) {
  if (query.table === "course_runs" && query.orFilter) {
    return {
      data: [
        {
          id: RUN_ID,
          title: "Trener 1 · Oslo",
          arrangement_id: courseArrangement,
        },
      ],
      error: null,
    };
  }
  if (query.table === "course_runs") {
    return {
      data: {
        id: "run-1",
        title: "Trener 1 · Oslo",
        course_templates: { code: courseCode },
      },
      error: null,
    };
  }
  // Ingen påmeldinger på DETTE kurset: uten globalt oppslag ser
  // forhåndsvisningen ingen eksisterende personer i det hele tatt.
  if (query.table === "enrollments") {
    return {
      data: query.columns?.includes("certificates!inner")
        ? diplomas.map((id) => ({ profile_id: id }))
        : [],
      error: null,
    };
  }
  if (query.table === "profiles" && query.inColumn === "id") {
    return { data: beforePortal.map((id) => ({ id })), error: null };
  }
  if (query.table === "profiles" && query.inColumn === "normalized_email") {
    const wanted = new Set(query.inValues ?? []);
    return {
      data: wanted.has(globalProfile.normalized_email) ? [globalProfile] : [],
      error: null,
    };
  }
  return { data: [], error: null };
}

const adminClient = {
  from(table: string) {
    const query: QueryRecord = { table };
    queries.push(query);

    const builder = {
      select: (columns: string) => {
        query.columns = columns;
        return builder;
      },
      eq: () => builder,
      gte: () => builder,
      or: (filter: string) => {
        query.orFilter = filter;
        return builder;
      },
      in: (column: string, values: readonly string[]) => {
        query.inColumn = column;
        query.inValues = values;
        return builder;
      },
      maybeSingle: async () => reply(query),
      then: (
        resolve: (value: unknown) => unknown,
        rejectWith?: (reason: unknown) => unknown,
      ) => Promise.resolve(reply(query)).then(resolve, rejectWith),
    };
    return builder;
  },
};

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => adminClient,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
  }),
}));

vi.mock("@/features/access/require-administrator", () => ({
  isAdministrator: async () => true,
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

import { previewCheckinImportAction } from "@/app/(admin)/admin/import/actions";
import { packageWorkbook, rowXml, textCell } from "@/features/reporting/xlsx";

function checkinFile(rows: readonly (readonly string[])[]): File {
  const sheet = [
    ["Fornavn", "Etternavn", "E-post", "Klubb", "Fødselsår"],
    ...rows,
  ];
  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet
    .map((cells, index) =>
      rowXml(
        index + 1,
        cells.flatMap((value, column) =>
          value === "" ? [] : [textCell(column + 1, index + 1, value)],
        ),
      ),
    )
    .join("")}</sheetData></worksheet>`;

  const bytes = packageWorkbook({
    sheetName: "Deltakere",
    worksheetXml,
    stylesXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="1"><xf/></cellXfs></styleSheet>`,
    title: "Checkin-eksport",
  });

  return new File([bytes], "checkin.xlsx");
}

function formDataWith(file: File, arrangementId = ""): FormData {
  const data = new FormData();
  data.set("courseRunId", RUN_ID);
  data.set("arrangementId", arrangementId);
  data.set("file", file);
  return data;
}

describe("previewCheckinImportAction: samme oppslagsgrunnlag som lagringen", () => {
  beforeEach(() => {
    queries.length = 0;
    courseArrangement = null;
    courseCode = "T1";
    diplomas = [];
    beforePortal = [];
  });

  it("viser en profil fra et annet kurs som «oppdater», ikke «ny»", async () => {
    const state = await previewCheckinImportAction(
      { status: "idle" },
      formDataWith(
        checkinFile([
          ["Kari", "Nordmann", "kari@klubb.no", "Bergen GK", "1990"],
        ]),
      ),
    );

    expect(state.status).toBe("ready");
    if (state.status !== "ready") return;

    // «Ny» her ville vært løgnen: lagringen finner profilen på e-post og
    // skriver klubben om fra Losby GK til Bergen GK.
    expect(state.counts.ny).toBe(0);
    expect(state.counts.oppdater).toBe(1);
    expect(state.rows[0].detail).toMatch(/meldes på kurset/i);

    // Oppslaget må faktisk ha gått mot profilregisteret på e-post.
    expect(
      queries.some(
        (query) =>
          query.table === "profiles" &&
          query.inColumn === "normalized_email" &&
          query.inValues?.includes("kari@klubb.no"),
      ),
    ).toBe(true);
  });

  it("beholder «ny» for en e-post som ikke finnes noe sted", async () => {
    const state = await previewCheckinImportAction(
      { status: "idle" },
      formDataWith(
        checkinFile([["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"]]),
      ),
    );

    expect(state.status).toBe("ready");
    if (state.status !== "ready") return;
    expect(state.counts.ny).toBe(1);
    expect(state.counts.oppdater).toBe(0);
  });

  it("stopper en fil fra et annet arrangement enn kurset er koblet til", async () => {
    courseArrangement = "111111";
    const state = await previewCheckinImportAction(
      { status: "idle" },
      formDataWith(
        checkinFile([["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"]]),
        "215478",
      ),
    );

    expect(state.status).toBe("error");
    if (state.status !== "error") return;
    expect(state.message).toMatch(/arrangement 111111/);
  });

  it("tar med arrangements-ID-en til bekreftelsessteget", async () => {
    const state = await previewCheckinImportAction(
      { status: "idle" },
      formDataWith(
        checkinFile([["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"]]),
        "215478",
      ),
    );

    expect(state.status).toBe("ready");
    if (state.status !== "ready") return;
    expect(state.arrangementId).toBe("215478");
    expect(state.courseDraft).toBe("");
  });

  const twoPeople = () =>
    formDataWith(
      checkinFile([
        ["Kari", "Nordmann", "kari@klubb.no", "Losby GK", "1990"],
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
      ]),
    );

  it("varsler om manglende diplom på Trener 2, men melder på likevel", async () => {
    courseCode = "T2";
    const state = await previewCheckinImportAction(
      { status: "idle" },
      twoPeople(),
    );

    if (state.status !== "ready") throw new Error("ikke klar");
    expect(state.missingDiploma).toBe(2);
    expect(state.rows.map((row) => row.status)).toEqual(["oppdater", "ny"]);
    for (const row of state.rows) {
      expect(row.detail).toMatch(/^Mangler diplom fra Trener 1\./);
      expect(row.flagged).toBe(true);
    }
    expect(JSON.parse(state.payload)).toHaveLength(2);
  });

  it.each([
    ["diplom i portalen", () => (diplomas = ["profile-kari"])],
    ["nivået fra før portalen", () => (beforePortal = ["profile-kari"])],
  ])("varsler ikke om den som har %s", async (_name, arrange) => {
    courseCode = "T3";
    arrange();
    const state = await previewCheckinImportAction(
      { status: "idle" },
      twoPeople(),
    );

    if (state.status !== "ready") throw new Error("ikke klar");
    expect(state.missingDiploma).toBe(1);
    expect(state.rows[0].detail).not.toMatch(/diplom/);
    expect(state.rows[1].detail).toMatch(/Mangler diplom fra Trener 2/);
  });

  it("krever ikke diplom på Trener 1", async () => {
    const state = await previewCheckinImportAction(
      { status: "idle" },
      twoPeople(),
    );

    if (state.status !== "ready") throw new Error("ikke klar");
    expect(state.missingDiploma).toBe(0);
  });
});
