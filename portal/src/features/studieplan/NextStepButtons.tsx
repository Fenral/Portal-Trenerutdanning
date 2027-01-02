import Link from "next/link";

import { ModuleButtons } from "@/features/learning/PensumThemes";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";

import type { NextStep } from "./next-step";

/**
 * Knappene til neste steg. Hjem og Læringsløp viser det samme steget med de
 * samme knappene, så deltakeren aldri får to ulike svar på «hva gjør jeg nå?».
 */
export function NextStepButtons({
  learningPath,
  step,
}: Readonly<{
  learningPath: StudentLearningPathView;
  step: NextStep;
}>) {
  if (step.kind === "pensum") {
    return (
      <ModuleButtons item={step.item} learningPath={learningPath} primary />
    );
  }
  if (step.kind === "link") {
    return (
      <Link
        aria-label={`Åpne: ${step.title}`}
        className="ds-button"
        data-variant="primary"
        href={step.href}
      >
        Åpne
      </Link>
    );
  }
  return null;
}
