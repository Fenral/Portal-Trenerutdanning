import { formatHours } from "@/features/practice/plan-model";

/**
 * Svarene om én deltaker, skrevet likt for alle roller (mål 1, 30.12.2026):
 * hvor langt deltakeren har kommet i hvert krav. Hjem, Læringsløp,
 * kurslærerens liste og deltakerside og administratorens sider lager teksten
 * her, så tallene ikke kan skrives på to måter.
 *
 * Elementet som viser et svar, merkes med `svarProps`. Prøven
 * `tests/proever/samme-svar.mjs` leser merkene og feiler når to sider viser
 * ulikt svar om samme deltaker.
 */
export type AnswerKey =
  "neste" | "status" | "krav" | "pensum" | "praksis" | "oppmote" | "eksamen";

export type Answer = Readonly<{ text: string; done: boolean }>;

/** Vises i stedet for tallet når kravet er oppfylt. */
export const ANSWER_DONE = "Fullført";

export function pensumAnswer(done: number, total: number): Answer {
  return {
    text: total === 0 ? "Ikke lagt inn" : `${done} av ${total}`,
    done: total > 0 && done >= total,
  };
}

/**
 * «12,5 av 90 t». Ferdig først når praksisen er godkjent, og da står det
 * «Fullført»: en godkjent praksis skal ikke leses som «0 av 90 t».
 */
export function practiceAnswer(
  loggedMinutes: number,
  requiredMinutes: number,
  approved: boolean,
): Answer {
  return {
    text: approved
      ? ANSWER_DONE
      : `${formatHours(loggedMinutes)} av ${formatHours(requiredMinutes)} t`,
    done: approved,
  };
}

/** «92 %», eller «Ikke ført» før den første samlingen er ført. */
export function attendanceAnswer(
  input: Readonly<{
    recorded: boolean;
    percentage: number;
    /** Alle samlingene er ført, og kravet på 80 % er nådd. */
    met: boolean;
  }> | null,
): Answer {
  return {
    text: input?.recorded ? `${input.percentage} %` : "Ikke ført",
    done: Boolean(input?.met),
  };
}

export function examAnswer(passed: number, total: number): Answer {
  return {
    text: total === 0 ? "Ikke lagt inn" : `${passed} av ${total}`,
    done: total > 0 && passed >= total,
  };
}

/**
 * Den som har fullført kurset (diplom), har fullført alle kravene, også når
 * det er lagt til pensum eller eksamener etterpå. Alle roller ser «Fullført».
 */
export function issuedAnswer(answer: Answer, issued: boolean): Answer {
  return issued ? { text: ANSWER_DONE, done: true } : answer;
}

/** «2 av 4» krav fullført. */
export function requirementCount(done: number, total: number): string {
  return `${done} av ${total}`;
}

/** Merket prøven leser. `value` brukes når svaret ikke står som tekst. */
export function svarProps(
  key: AnswerKey,
  options: Readonly<{ done?: boolean; value?: string }> = {},
): Record<string, string> {
  return {
    "data-svar": key,
    ...(options.done === undefined
      ? {}
      : { "data-ferdig": options.done ? "ja" : "nei" }),
    ...(options.value === undefined ? {} : { "data-verdi": options.value }),
  };
}

/** «46,5 t» eller «45 timer totalt» → minutter. Ukjent tekst gir 0. */
export function minutesFromLabel(label: string | null | undefined): number {
  const match = /(\d+(?:[.,]\d+)?)/.exec(label ?? "");
  return match ? Math.round(Number(match[1].replace(",", ".")) * 60) : 0;
}
