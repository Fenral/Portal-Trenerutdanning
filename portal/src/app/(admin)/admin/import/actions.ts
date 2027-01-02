"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { osloToday } from "@/features/announcements/announcements";
import {
  createCourseFromDraft,
  parseCourseDraft,
  validateCourseDraft,
} from "@/features/courses/create-from-draft";
import { ALREADY_ACTIVE_ERROR } from "@/features/courses/one-course";
import { normalizeArrangementId } from "@/features/import/arrangement";
import { checkArrangementInDatabase } from "@/features/import/arrangement-data";
import { planCheckinPreview } from "@/features/import/checkin-preview";
import { loadLocationRegister } from "@/features/locations/register";
import { readWorkbookRows } from "@/features/import/xlsx-reader";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdministrator } from "@/features/access/require-administrator";

const pagePath = "/admin/import";

/** Maks filstørrelse før vi i det hele tatt leser innholdet. */
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ImportPreviewState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      /** Tom når kurset opprettes sammen med importen. */
      courseRunId: string;
      /** Utkastet til nytt kurs (JSON), ellers tom. */
      courseDraft: string;
      courseTitle: string;
      arrangementId: string;
      fileName: string;
      counts: Record<string, number>;
      /** Kolonner i filen som ikke leses. */
      unreadColumns: readonly string[];
      missingPhoneColumn: boolean;
      /** Meldes på, men mangler diplom fra nivået under. */
      missingDiploma: number;
      clubFromInvoice: boolean;
      payload: string;
      /** Klubbkontaktene (JSON), også for dem som er på kurset fra før. */
      contacts: string;
      contactCount: number;
      /** Velkomst-e-post er forhåndsvalgt når kurset ikke er ferdig. */
      welcomeByDefault: boolean;
      /** Deltakere som ikke kan meldes på før e-posten er rettet. */
      withoutEmail: { sheetRow: number; name: string }[];
      rows: {
        sheetRow: number;
        status: string;
        name: string;
        email: string;
        club: string;
        phone: string;
        mentor: string;
        detail: string;
        flagged: boolean;
      }[];
    };

/**
 * Leser opplastet Checkin-fil og viser hva importen VILLE gjort. Ingenting
 * skrives her — forhåndsvisningen skal kunne stoles på nettopp fordi den ikke
 * har bivirkninger.
 */
export async function previewCheckinImportAction(
  _previous: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    redirect(pagePath);
  }

  const newCourse = formData.get("mode") === "new";
  const courseRunId = newCourse
    ? ""
    : String(formData.get("courseRunId") ?? "").trim();
  const file = formData.get("file");
  const arrangementId = normalizeArrangementId(
    String(formData.get("arrangementId") ?? ""),
  );

  if (!newCourse && !GUID.test(courseRunId)) {
    return { status: "error", message: "Velg et kurs først." };
  }
  if (arrangementId === undefined) {
    return {
      status: "error",
      message: "Arrangements-ID kan bare inneholde sifre (opptil 12).",
    };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Velg en Excel-fil fra Checkin." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      status: "error",
      message: "Filen er større enn 10 MB. Last opp originaleksporten.",
    };
  }

  let courseTitle: string;
  let courseDraft = "";
  let courseEndsOn: string;
  let newCourseLevel: string | undefined;
  if (newCourse) {
    const draft = parseCourseDraft(formData.get("course"));
    if (!draft) {
      return { status: "error", message: "Fyll ut opplysningene om kurset." };
    }
    const validated = validateCourseDraft(
      draft,
      await loadLocationRegister(adminClient),
    );
    if (!validated.ok) {
      return { status: "error", message: validated.message };
    }
    courseTitle = validated.input.title;
    courseEndsOn = validated.input.endsOn;
    courseDraft = JSON.stringify(draft);
    newCourseLevel = draft.templateCode;
  } else {
    const course = await adminClient
      .from("course_runs")
      .select("id,title,ends_on")
      .eq("id", courseRunId)
      .maybeSingle();
    if (course.error || !course.data) {
      return { status: "error", message: "Fant ikke kurset." };
    }
    courseTitle = course.data.title as string;
    courseEndsOn = course.data.ends_on as string;
  }

  const arrangement = await checkArrangementInDatabase(adminClient, {
    arrangementId,
    courseRunId: courseRunId || null,
    courseTitle,
  });
  if (!arrangement.ok) {
    return { status: "error", message: arrangement.message };
  }

  try {
    const sheet = readWorkbookRows(new Uint8Array(await file.arrayBuffer()));
    const plan = await planCheckinPreview(
      adminClient,
      courseRunId || null,
      sheet,
      newCourseLevel,
    );

    const contacts = plan.rows.flatMap((row) =>
      row.person?.contactEmail && row.status !== "mulig_duplikat"
        ? [
            {
              email: row.person.email,
              contactName: row.person.contactName ?? null,
              contactEmail: row.person.contactEmail,
            },
          ]
        : [],
    );

    return {
      status: "ready",
      courseRunId,
      courseDraft,
      courseTitle,
      arrangementId: arrangementId ?? "",
      fileName: file.name,
      counts: plan.counts,
      unreadColumns: plan.unreadColumns,
      missingPhoneColumn: plan.missingPhoneColumn,
      missingDiploma: plan.missingDiploma,
      clubFromInvoice: plan.clubFromInvoice,
      // Radene sendes med til bekreftelsessteget, så filen ikke må lagres på
      // serveren. Spec §12: råfilen skal ikke bli liggende.
      payload: JSON.stringify(
        plan.rows
          .filter(
            (row) =>
              row.person && (row.status === "ny" || row.status === "oppdater"),
          )
          .map((row) => ({
            status: row.status,
            displayName: row.person!.displayName,
            email: row.person!.email,
            clubName: row.person!.clubName,
            phone: row.person!.phone ?? null,
            birthYear: row.person!.birthYear,
            gender: row.person!.gender ?? null,
            mentorName: row.person!.mentorName ?? null,
            mentorEmail: row.person!.mentorEmail ?? null,
          })),
      ),
      contacts: JSON.stringify(contacts),
      contactCount: new Set(contacts.map((item) => item.contactEmail)).size,
      // Demoen skal ikke skrive til noen, og et ferdig kurs trenger det ikke.
      welcomeByDefault: !isDemoMode() && courseEndsOn >= osloToday(new Date()),
      withoutEmail: plan.rows
        .filter((row) => row.problem === "email")
        .map((row) => ({ sheetRow: row.sheetRow, name: row.name })),
      rows: plan.rows.map((row) => ({
        sheetRow: row.sheetRow,
        status: row.status,
        name: row.name || "—",
        email: row.person?.email ?? "—",
        club: row.person?.clubName || "—",
        phone: row.person?.phone ?? "—",
        mentor: row.person?.mentorName
          ? [row.person.mentorName, row.person.mentorEmail]
              .filter(Boolean)
              .join(", ")
          : "—",
        detail:
          row.reason ??
          (row.changes.length > 0 ? `Endres: ${row.changes.join(", ")}` : ""),
        flagged: row.flagged ?? false,
      })),
    };
  } catch (error) {
    // Feilmeldingene fra parser og planlegger er skrevet for administratoren.
    const raw = error instanceof Error ? error.message : "";
    return {
      status: "error",
      message: raw.includes(":") ? raw.slice(raw.indexOf(":") + 1).trim() : raw,
    };
  }
}

async function enrollmentIds(
  adminClient: SupabaseClient,
  courseRunId: string,
): Promise<Set<string>> {
  const { data, error } = await adminClient
    .from("enrollments")
    .select("id")
    .eq("course_run_id", courseRunId);
  if (error) throw new Error("IMPORT_ENROLLMENTS_QUERY_FAILED");
  return new Set((data ?? []).map((row) => row.id as string));
}

export type ImportCommitState =
  | { status: "idle" }
  | { status: "error"; message: string; courseRunId?: string }
  | {
      status: "done";
      created: number;
      updated: number;
      enrolled: number;
      courseRunId: string;
      courseCreated: boolean;
      /** False når kurset ble opprettet uten at kurslærerne fikk tilgang. */
      teachersGranted: boolean;
      /** False når program og presentasjoner ikke fulgte med «Dupliser». */
      materialCopied: boolean;
      /** Antall i kø for velkomst-e-post, eller null når det feilet. */
      welcomed: number | null;
    };

/**
 * Gjennomfører importen. Kaller den ene skrivende funksjonen, som selv
 * håndhever administratorrolle og er idempotent — kjører du samme fil igjen,
 * er det ingenting å endre.
 */
export async function commitCheckinImportAction(
  _previous: ImportCommitState,
  formData: FormData,
): Promise<ImportCommitState> {
  if (String(formData.get("confirm") ?? "") !== "yes") {
    return {
      status: "error",
      message: "Kryss av for at du vil gjennomføre importen.",
    };
  }

  const payload = String(formData.get("payload") ?? "");

  let rows: unknown;
  try {
    rows = JSON.parse(payload);
  } catch {
    return {
      status: "error",
      message: "Mistet forhåndsvisningen. Last opp filen på nytt.",
    };
  }

  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  const adminClient = createSupabaseAdminClient();
  // Steget skriver med tjenesteklienten (kurs, arrangements-ID), så rollen
  // sjekkes her og ikke bare i databasefunksjonen.
  if (!user || !(await isAdministrator(user.id, adminClient))) {
    return {
      status: "error",
      message: "Du har ikke tilgang til å gjennomføre importen.",
    };
  }

  const arrangementId =
    normalizeArrangementId(String(formData.get("arrangementId") ?? "")) ?? null;
  let courseRunId = String(formData.get("courseRunId") ?? "").trim();
  let courseCreated = false;
  let teachersGranted = true;
  let materialCopied = true;

  if (courseRunId === "") {
    const draft = parseCourseDraft(formData.get("course"));
    if (!draft) {
      return {
        status: "error",
        message: "Mistet opplysningene om kurset. Last opp filen på nytt.",
      };
    }
    const arrangement = await checkArrangementInDatabase(adminClient, {
      arrangementId,
      courseRunId: null,
      courseTitle: draft.title,
    });
    if (!arrangement.ok) {
      return { status: "error", message: arrangement.message };
    }
    const created = await createCourseFromDraft(
      draft,
      { server: client, admin: adminClient },
      await loadLocationRegister(adminClient),
      { arrangementId },
    );
    if (!created.ok) {
      return {
        status: "error",
        message: `Kurset ble ikke opprettet. ${created.message}`,
      };
    }
    courseRunId = created.courseRunId;
    courseCreated = true;
    teachersGranted = created.teachersGranted;
    materialCopied = created.materialCopied;
    revalidatePath("/admin/courses");
  } else {
    if (!GUID.test(courseRunId)) {
      return { status: "error", message: "Ugyldig kurs." };
    }
    const course = await adminClient
      .from("course_runs")
      .select("title")
      .eq("id", courseRunId)
      .maybeSingle();
    const arrangement = await checkArrangementInDatabase(adminClient, {
      arrangementId,
      courseRunId,
      courseTitle: (course.data?.title as string | undefined) ?? "Kurset",
    });
    if (!arrangement.ok) {
      return { status: "error", message: arrangement.message };
    }
    if (arrangement.store) {
      await adminClient
        .from("course_runs")
        .update({ arrangement_id: arrangementId })
        .eq("id", courseRunId);
    }
  }

  // Bare dem importen melder på nå, skal få velkomst-e-post.
  const before = await enrollmentIds(adminClient, courseRunId);
  const { data, error } = await client.rpc("commit_checkin_import", {
    target_course_run_id: courseRunId,
    rows,
  });

  if (error) {
    return {
      status: "error",
      courseRunId: courseCreated ? courseRunId : undefined,
      message:
        error.message === "IMPORT_FORBIDDEN"
          ? "Du har ikke tilgang til å gjennomføre importen."
          : error.message === ALREADY_ACTIVE_ERROR
            ? "Minst én deltaker ble meldt på et annet kurs etter forhåndsvisningen. Ingen er importert. Last opp filen på nytt."
            : courseCreated
              ? "Kurset er opprettet, men deltakerne ble ikke importert. Velg kurset i lista og prøv igjen."
              : "Importen ble ikke gjennomført. Prøv igjen.",
    };
  }

  const result = (data ?? {}) as Record<string, number>;
  const after = await enrollmentIds(adminClient, courseRunId);
  let contacts: unknown = [];
  try {
    contacts = JSON.parse(String(formData.get("contacts") ?? "[]"));
  } catch {
    // Uten kontaktene går velkomst-e-posten bare til deltakerne.
  }
  const signups = await client.rpc("register_signups", {
    target_course_run_id: courseRunId,
    target_contacts: contacts,
    new_enrollment_ids: [...after].filter((id) => !before.has(id)),
    send_welcome: formData.get("welcome") === "yes",
  });
  return {
    status: "done",
    created: result.created ?? 0,
    updated: result.updated ?? 0,
    enrolled: result.enrolled ?? 0,
    courseRunId,
    courseCreated,
    teachersGranted,
    materialCopied,
    welcomed: signups.error ? null : (signups.data as number),
  };
}
