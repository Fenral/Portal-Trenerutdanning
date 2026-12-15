import { z } from "zod";

const DatabaseId = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);

const Heading = z.object({
  type: z.literal("heading"),
  level: z.union([z.literal(2), z.literal(3)]),
  text: z.string().trim().min(1).max(180),
});

const Paragraph = z.object({
  type: z.literal("paragraph"),
  text: z.string().trim().min(1).max(10_000),
});

const Image = z.object({
  type: z.literal("image"),
  assetId: DatabaseId,
  alt: z.string().trim().min(1).max(240),
  caption: z.string().trim().max(500).optional(),
});

const File = z.object({
  type: z.literal("file"),
  assetId: DatabaseId,
  label: z.string().trim().min(1).max(120),
});

const ExternalLink = z.object({
  type: z.literal("external_link"),
  url: z.string().url(),
  label: z.string().trim().min(1).max(120),
});

const VIDEO_HOSTS = {
  trackman: ["trackmangolf.com"],
  youtube: ["youtube.com", "youtube-nocookie.com", "youtu.be"],
} as const;

function isHostAllowed(hostname: string, allowedDomains: readonly string[]) {
  const normalizedHostname = hostname.toLowerCase();

  return allowedDomains.some(
    (domain) =>
      normalizedHostname === domain ||
      normalizedHostname.endsWith(`.${domain}`),
  );
}

/** Strukturen til en videoblokk, uten publiseringskravene. Kladdschemaet
 *  bruker denne direkte: en kladd som mangler teksting skal kunne åpnes og
 *  rettes — det er publiseringen som stoppes (publishBlockReason). */
const VideoFields = z
  .object({
    type: z.literal("video"),
    provider: z.enum(["youtube", "trackman", "uploaded"]),
    url: z.string().url().optional(),
    assetId: DatabaseId.optional(),
    required: z.boolean(),
    /** VTT-fil med teksting. Kun for opplastet video — vi kan ikke hoste
     *  teksting for YouTube eller TrackMan. */
    captionsAssetId: DatabaseId.optional(),
    /**
     * Redaktørens bekreftelse på at en EKSTERN video har teksting hos
     * leverandøren. Vi kan ikke verifisere det maskinelt, så det er en
     * eksplisitt menneskelig erklæring — ikke en antakelse.
     */
    captionsConfirmedAtProvider: z.boolean().optional(),
    /** Tekstalternativ; erstatter teksting kun for video uten lyd. */
    transcript: z.string().trim().min(20).optional(),
    /**
     * Redaktøren erklærer eksplisitt at videoen er uten tale/lyd. Default er
     * true, fordi en video som ikke er vurdert skal behandles som om den har
     * lyd — det er den trygge antakelsen.
     */
    hasAudio: z.boolean().default(true),
  });

const Video = VideoFields.superRefine((value, context) => {
    // UU-01 / WCAG 1.2.2: obligatorisk video med lyd må ha teksting. En
    // transkripsjon alene dekker ikke synkron teksting for døve og
    // hørselshemmede, så den godtas bare når videoen er erklært lydløs — og
    // da må den til gjengjeld beskrive det som vises.
    // Teksting hostes bare for opplastet video; for eksterne leverandører
    // ville en captionsAssetId gitt falsk trygghet — avspilleren deres leser
    // den aldri.
    if (value.provider !== "uploaded" && value.captionsAssetId) {
      context.addIssue({
        code: "custom",
        message:
          "Ekstern video kan ikke ha opplastet teksting. Bekreft i stedet at videoen er tekstet hos leverandøren.",
        path: ["captionsAssetId"],
      });
    }

    if (value.provider === "uploaded" && value.captionsConfirmedAtProvider) {
      context.addIssue({
        code: "custom",
        message:
          "Opplastet video må ha teksting som fil, ikke en bekreftelse om leverandør.",
        path: ["captionsConfirmedAtProvider"],
      });
    }

    const hasCaptions =
      value.provider === "uploaded"
        ? Boolean(value.captionsAssetId)
        : value.captionsConfirmedAtProvider === true;

    if (value.required && !hasCaptions) {
      if (value.hasAudio) {
        context.addIssue({
          code: "custom",
          message:
            value.provider === "uploaded"
              ? "Obligatorisk video må ha teksting (VTT). Har videoen ingen lyd, merk den som lydløs og legg ved et tekstalternativ."
              : "Obligatorisk video må være tekstet. Bekreft at leverandøren har teksting, eller merk videoen som lydløs og legg ved et tekstalternativ.",
          path:
            value.provider === "uploaded"
              ? ["captionsAssetId"]
              : ["captionsConfirmedAtProvider"],
        });
      } else if (!value.transcript) {
        context.addIssue({
          code: "custom",
          message:
            "Lydløs video må ha et tekstalternativ som beskriver det som vises.",
          path: ["transcript"],
        });
      }
    }

    if (value.provider === "uploaded") {
      if (!value.assetId) {
        context.addIssue({
          code: "custom",
          message: "Opplastet video må peke på en mediefil.",
          path: ["assetId"],
        });
      }

      if (value.url) {
        context.addIssue({
          code: "custom",
          message: "Opplastet video kan ikke bruke ekstern URL.",
          path: ["url"],
        });
      }
      return;
    }

    if (!value.url) {
      context.addIssue({
        code: "custom",
        message: "Ekstern video må ha en URL.",
        path: ["url"],
      });
      return;
    }

    const hostname = new URL(value.url).hostname;
    if (!isHostAllowed(hostname, VIDEO_HOSTS[value.provider])) {
      context.addIssue({
        code: "custom",
        message: "Videoleverandør og vertsnavn samsvarer ikke.",
        path: ["url"],
      });
    }

    if (value.assetId) {
      context.addIssue({
        code: "custom",
        message: "Ekstern video kan ikke peke på en opplastet mediefil.",
        path: ["assetId"],
      });
    }
  });

const Callout = z.object({
  type: z.literal("callout"),
  tone: z.enum(["info", "practice", "warning"]),
  title: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(2_000),
});

const InteractiveSequence = z
  .object({
    type: z.literal("interactive_sequence"),
    desktopMode: z.enum(["scroll", "next_previous"]),
    mobileMode: z.literal("stacked"),
    steps: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z0-9-]+$/),
          title: z.string().trim().min(1).max(120),
          text: z.string().trim().min(1).max(2_000),
          assetId: DatabaseId.optional(),
        }),
      )
      .min(2)
      .max(30),
  })
  .superRefine((value, context) => {
    const stepIds = value.steps.map((step) => step.id);
    if (new Set(stepIds).size !== stepIds.length) {
      context.addIssue({
        code: "custom",
        message: "Steg-ID-er må være unike.",
        path: ["steps"],
      });
    }
  });

export const ContentBlock = z.discriminatedUnion("type", [
  Heading,
  Paragraph,
  Image,
  File,
  ExternalLink,
  Video,
  Callout,
  InteractiveSequence,
]);

export const ContentDocument = z.object({
  locale: z.literal("nb-NO"),
  format: z.enum(["short_page", "scroll_story"]),
  blocks: z.array(ContentBlock).min(1).max(200),
});

export type ContentDocument = z.infer<typeof ContentDocument>;

/**
 * Kladdschemaet (UU-01): samme struktur som ContentDocument, men uten
 * publiseringskravene på video (teksting, leverandørbekreftelse,
 * URL/assetId-konsistens). En kladd som mangler teksting skal kunne åpnes,
 * vises og rettes i redaktøren — publiseringsporten (publishBlockReason)
 * bruker det strenge schemaet og stopper publisering.
 */
const ContentBlockDraft = z.discriminatedUnion("type", [
  Heading,
  Paragraph,
  Image,
  File,
  ExternalLink,
  VideoFields,
  Callout,
  InteractiveSequence,
]);

export const ContentDocumentDraft = z.object({
  locale: z.literal("nb-NO"),
  format: z.enum(["short_page", "scroll_story"]),
  blocks: z.array(ContentBlockDraft).min(1).max(200),
});
