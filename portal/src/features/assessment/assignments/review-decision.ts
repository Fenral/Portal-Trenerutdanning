import type { StatusTone } from "@/components/ui/Status";

export type ReviewDecisionAction =
  | "request_revision"
  | "approve"
  | "grade"
  | "reopen";

export type ReviewDecisionScale = "pass_fail" | "letter" | null;

/**
 * LÆR-07 / STU-08: ett vedtak, én etikett — uansett hvor det vises.
 *
 * Uttømmende over hele ReviewRow["action"]-unionen (håndhevet av
 * `satisfies never` i default-grenen, ikke bare av kommentaren). Før denne
 * fantes viste både «grade» og «reopen» som «Bedt om utbedring» —
 * en godkjent karakter og en gjenåpning av en allerede vurdert innlevering
 * ble lest som avvist arbeid. Deles av lærerens vurderingshistorikk og
 * studentens innleveringsliste, slik at de to flatene aldri kan si to ulike
 * ting om samme vedtak.
 */
export function describeReviewDecision(
  action: ReviewDecisionAction,
  scale: ReviewDecisionScale,
  resultValue: string | null,
): Readonly<{ label: string; tone: StatusTone }> {
  switch (action) {
    case "approve":
      return { label: "Godkjent", tone: "success" };
    case "grade":
      if (scale === "letter" && resultValue) {
        return {
          label: `Karakter ${resultValue}`,
          tone: resultValue === "F" ? "error" : "success",
        };
      }
      // Karakteren mangler av en grunn vi ikke kjenner her — vis at det er
      // vurdert uten å late som vi vet utfallet.
      return { label: "Vurdert", tone: "info" };
    case "request_revision":
      // ÉN ordlyd for dette vedtaket i hele portalen. Læringsoversikten,
      // studieløpet og innleveringssidens sikkerhetsnett sa allerede «Må
      // utbedres»; «Bedt om utbedring» var en fjerde formulering for samme
      // tilstand, og STU-08 krever at flatene sier det samme.
      return { label: "Må utbedres", tone: "warning" };
    case "reopen":
      // Læreren har åpnet en allerede godkjent/vurdert innlevering for en ny
      // runde — ikke det samme vedtaket som en ordinær utbedringsbestilling.
      return { label: "Åpnet på nytt for ny vurdering", tone: "neutral" };
    default:
      action satisfies never;
      return { label: "Ukjent vedtak", tone: "neutral" };
  }
}
