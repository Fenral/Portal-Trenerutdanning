import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import {
  findRegisteredLocation,
  type RegisteredLocation,
} from "@/features/locations/register";

import {
  copyLearningPath,
  listLearningPathSources,
} from "./copy-learning-path";
import { createCourseRun } from "./create-course-run";
import type { CreateCourseRunInput } from "./schema";
import {
  draftLocationName,
  MAX_SESSIONS,
  sessionHours,
  type CourseDraft,
} from "./season";
import { SupabaseCourseRunRepository } from "./supabase-repository";

const time = z.string().regex(/^\d{2}:\d{2}$/);
const date = z.union([z.literal(""), z.iso.date()]);

/** Skjemaets utkast slik nettleseren sender det (JSON i ett skjult felt). */
export const CourseDraftSchema = z.object({
  templateCode: z.enum(["T1", "T2", "T3"]),
  title: z.string().max(200),
  locationKey: z.string().max(200),
  locationName: z.string().max(200),
  startsOn: date,
  endsOn: date,
  teacherIds: z.array(z.guid()).max(20),
  copyLearningPath: z.boolean(),
  sessions: z
    .array(
      z.object({
        title: z.string().max(200),
        startsOn: date,
        startsAt: z.union([z.literal(""), time]),
        endsOn: date,
        endsAt: z.union([z.literal(""), time]),
        location: z.string().max(200),
        contact: z.string().max(200),
        type: z.enum(["regular", "youth_drive"]),
        required: z.boolean(),
        hours: z.string().max(3).nullish(),
        sourceSessionId: z.guid().nullish(),
      }),
    )
    .max(MAX_SESSIONS),
});

export function parseCourseDraft(raw: unknown): CourseDraft | null {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const parsed = CourseDraftSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const osloOffsetFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Oslo",
  timeZoneName: "longOffset",
});

/** Lokal Oslo-tid som ISO-tidspunkt med riktig sommer-/vintertid. */
export function osloTimestamp(day: string, clock: string): string {
  const localTime = clock || "09:00";
  const offsetName = osloOffsetFormatter
    .formatToParts(new Date(`${day}T${localTime}:00Z`))
    .find((part) => part.type === "timeZoneName")?.value;
  const offset =
    offsetName === "GMT"
      ? "+00:00"
      : offsetName?.match(/^GMT([+-]\d{2}:\d{2})$/)?.[1];

  if (!offset) {
    throw new Error("COURSE_SESSION_TIME_ZONE_INVALID");
  }

  return `${day}T${localTime}:00${offset}`;
}

export const HOURS_MESSAGE =
  "Skriv timer oppmøte som et helt tall fra 1 til 99.";

export type DraftLocation = Readonly<{
  name: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
}>;

export type DraftValidation =
  | Readonly<{
      ok: true;
      input: Omit<CreateCourseRunInput, "templateId" | "correlationId">;
      location: DraftLocation;
      /** Kontakten i klubben, i samme rekkefølge som samlingene. */
      contacts: readonly string[];
      /** Samlingene de er duplisert fra, i samme rekkefølge. */
      sources: readonly (string | null)[];
    }>
  | Readonly<{ ok: false; message: string }>;

/**
 * Sjekker utkastet og lager input til databasefunksjonen. Feilmeldingene er
 * skrevet for administratoren og peker på feltet som må rettes. Samlinger uten
 * dato hoppes over, slik skjemaet sier.
 */
export function validateCourseDraft(
  draft: CourseDraft,
  register: readonly RegisteredLocation[],
): DraftValidation {
  const title = draft.title.trim();
  if (title.length < 2) {
    return { ok: false, message: "Skriv navn på kurset." };
  }
  if (!draft.startsOn) {
    return { ok: false, message: "Fyll inn når kurset starter." };
  }
  const endsOn = draft.endsOn || draft.startsOn;
  if (endsOn < draft.startsOn) {
    return {
      ok: false,
      message: "Kurset kan ikke slutte før det starter.",
    };
  }

  const locationText = draftLocationName(draft);
  const registered = draft.locationKey
    ? findRegisteredLocation(register, draft.locationKey)
    : null;
  if (draft.locationKey && !registered) {
    return {
      ok: false,
      message: "Kursstedet finnes ikke i registeret lenger. Velg på nytt.",
    };
  }
  if (draft.templateCode === "T1" && locationText.length < 2) {
    return { ok: false, message: "Trener 1 trenger et kurssted." };
  }

  const sessionPlan: CreateCourseRunInput["sessionPlan"] = [];
  const contacts: string[] = [];
  const sources: (string | null)[] = [];
  for (const [index, session] of draft.sessions.entries()) {
    const position = index + 1;
    if (!session.startsOn && !session.endsOn) continue;
    const sessionTitle = session.title.trim() || `Samling ${position}`;
    if (!session.startsOn) {
      return {
        ok: false,
        message: `${sessionTitle} mangler startdato.`,
      };
    }
    const startsAt = osloTimestamp(session.startsOn, session.startsAt);
    const endsAt = osloTimestamp(
      session.endsOn || session.startsOn,
      session.endsAt || "16:00",
    );
    if (new Date(endsAt) <= new Date(startsAt)) {
      return {
        ok: false,
        message: `${sessionTitle} slutter før den starter.`,
      };
    }
    const hours = sessionHours(session);
    if (!hours) {
      return { ok: false, message: `${sessionTitle}: ${HOURS_MESSAGE}` };
    }
    const contact = session.contact.trim();
    if (contact.length === 1) {
      return { ok: false, message: `${sessionTitle}: skriv hele kontakten.` };
    }
    contacts.push(contact);
    sources.push(session.sourceSessionId ?? null);
    const sessionLocation = session.location.trim();
    sessionPlan.push({
      title: sessionTitle,
      startsAt,
      endsAt,
      locationText: sessionLocation.length >= 2 ? sessionLocation : undefined,
      sessionType: session.type,
      isRequired: session.required,
      plannedMinutes: hours * 60,
    });
  }
  if (sessionPlan.length === 0) {
    return {
      ok: false,
      message: "Legg inn dato på minst én samling.",
    };
  }

  return {
    ok: true,
    input: {
      templateCode: draft.templateCode,
      title,
      startYear: Number(draft.startsOn.slice(0, 4)),
      startsOn: draft.startsOn,
      endsOn,
      locationName: locationText.length >= 2 ? locationText : undefined,
      sessions: sessionPlan.length,
      sessionPlan,
    },
    location: {
      name: registered?.name ?? (locationText || null),
      address: registered?.address ?? null,
      lat: registered?.lat ?? null,
      lng: registered?.lng ?? null,
    },
    contacts,
    sources,
  };
}

export type CreateFromDraftResult =
  | Readonly<{
      ok: true;
      courseRunId: string;
      learningPath: "copied" | "missing" | "skipped";
      /** False når kurset finnes, men kurslærerne ikke fikk tilgang. */
      teachersGranted: boolean;
      /** False når programmet ikke ble med fra kurset det er duplisert fra. */
      materialCopied: boolean;
    }>
  | Readonly<{ ok: false; message: string }>;

/**
 * Oppretter kurset fra et godkjent utkast: kurs og samlinger i én transaksjon,
 * deretter kurslærernes tilgang, adressen fra kursstedregisteret,
 * arrangements-ID og læringsløpet. De siste stegene er etterarbeid: feiler de, finnes kurset
 * likevel, og kurssiden viser hva som mangler.
 */
export async function createCourseFromDraft(
  draft: CourseDraft,
  clients: Readonly<{ server: SupabaseClient; admin: SupabaseClient }>,
  register: readonly RegisteredLocation[],
  options: Readonly<{ arrangementId?: string | null }> = {},
): Promise<CreateFromDraftResult> {
  const validated = validateCourseDraft(draft, register);
  if (!validated.ok) return validated;

  const { data: template, error: templateError } = await clients.admin
    .from("course_templates")
    .select("id,code")
    .eq("code", draft.templateCode)
    .maybeSingle();
  if (templateError || !template) {
    return { ok: false, message: "Fant ikke trinnet. Prøv igjen." };
  }

  let courseRunId: string;
  try {
    const created = await createCourseRun(
      {
        ...validated.input,
        templateId: template.id,
        correlationId: crypto.randomUUID(),
      },
      { repository: new SupabaseCourseRunRepository(clients.server) },
    );
    courseRunId = created.courseRunId;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/23505/.test(message)) {
      return { ok: false, message: "Et kurs med disse opplysningene finnes." };
    }
    return {
      ok: false,
      message: "Kurset ble ikke opprettet. Kontroller datoene og prøv igjen.",
    };
  }

  const teachersGranted =
    draft.teacherIds.length === 0 ||
    !(
      await clients.server.rpc("grant_course_teachers", {
        target_course_run_id: courseRunId,
        target_profile_ids: draft.teacherIds,
      })
    ).error;

  let materialCopied = true;
  if (validated.contacts.some(Boolean) || validated.sources.some(Boolean)) {
    // Feiler stille: kontakten kan settes under Samlinger på kurset.
    const saved = await clients.admin
      .from("course_sessions")
      .select("id")
      .eq("course_run_id", courseRunId)
      .order("sort_order");
    for (const [index, session] of (saved.data ?? []).entries()) {
      const contact = validated.contacts[index];
      if (!contact) continue;
      await clients.server.rpc("set_session_contact", {
        target_session_id: session.id,
        target_contact: contact,
      });
    }
    const pairs = (saved.data ?? []).flatMap((session, index) => {
      const source = validated.sources[index];
      return source ? [{ source, target: session.id }] : [];
    });
    if (validated.sources.some(Boolean)) {
      const copied = await clients.server.rpc("copy_session_material", {
        target_pairs: pairs,
      });
      materialCopied = !saved.error && !copied.error;
    }
  }

  const extra: Record<string, unknown> = {};
  if (validated.location.address) {
    extra.location_address = validated.location.address;
  }
  if (validated.location.lat !== null && validated.location.lng !== null) {
    extra.location_lat = validated.location.lat;
    extra.location_lng = validated.location.lng;
  }
  if (Object.keys(extra).length > 0) {
    // Feiler stille: adressen kan settes på /admin/kurssteder.
    await clients.admin.from("course_runs").update(extra).eq("id", courseRunId);
  }
  if (options.arrangementId) {
    await clients.admin
      .from("course_runs")
      .update({ arrangement_id: options.arrangementId })
      .eq("id", courseRunId);
  }

  let learningPath: "copied" | "missing" | "skipped" = "skipped";
  if (draft.copyLearningPath) {
    try {
      const [source] = await listLearningPathSources(
        clients.admin,
        template.id,
        courseRunId,
      );
      const copied = source
        ? await copyLearningPath(clients.server, source.id, courseRunId)
        : null;
      learningPath = copied?.ok ? "copied" : "missing";
    } catch {
      learningPath = "missing";
    }
  }

  return {
    ok: true,
    courseRunId,
    learningPath,
    teachersGranted,
    materialCopied,
  };
}
