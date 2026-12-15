import type { StatusTone } from "@/components/ui/Status";
import type { Pace } from "@/features/courses/pace";

/**
 * STU-06: ordene på plan-statusen bor ett sted. Terskelen som gir `Pace`
 * ligger i `features/courses/pace` og skal ikke kopieres; denne funksjonen
 * oversetter bare vedtaket til tekst og tone. Studenten og lærerlista må si
 * det samme om samme nivå — derfor ligger etikettene her og ikke i hver flate.
 */
export function describePace(pace: Pace): Readonly<{
  label: string;
  symbol: string;
  tone: StatusTone;
  /** Hva studenten faktisk skal gjøre med opplysningen. */
  advice: string;
}> {
  switch (pace) {
    case "green":
      return {
        label: "I rute",
        symbol: "✓",
        tone: "success",
        advice: "Du ligger på eller foran den anbefalte planen for kurset.",
      };
    case "yellow":
      return {
        label: "Litt bak",
        symbol: "!",
        tone: "warning",
        advice:
          "Du ligger litt bak den anbefalte planen. Ta neste aktivitet nå, så henter du inn.",
      };
    case "red":
      return {
        label: "Må følges opp",
        symbol: "!!",
        tone: "error",
        advice:
          "Du ligger langt bak den anbefalte planen, eller har en frist som er gått ut. Ta kontakt med kurslæreren din.",
      };
    default:
      pace satisfies never;
      return {
        label: "Ukjent status",
        symbol: "?",
        tone: "neutral",
        advice: "Vi klarte ikke å vurdere planstatusen din.",
      };
  }
}
