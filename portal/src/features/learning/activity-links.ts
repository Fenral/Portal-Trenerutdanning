import type {
  StudentLearningActivity,
  StudentLearningModule,
  StudentLearningPathView,
} from "./student-learning-data";
import { submissionOutcome } from "./submission-state";
import { withCourseScope } from "@/features/courses/my-courses";

/**
 * Pensum er en del av Læringsløp (Sivert 29.12.2026). Lenken åpner raden
 * Pensum, og temaet når det er oppgitt.
 */
export function pensumHref(courseRunId: string, moduleId?: string): string {
  const base = withCourseScope("/student/studieplan", courseRunId);
  return moduleId
    ? `${base}&tema=${encodeURIComponent(moduleId)}#tema-${moduleId}`
    : `${base}&krav=pensum#krav-pensum`;
}

/**
 * Siden for ett tema (en modul) når det kan være annet enn pensum. Er det
 * pensum, sender siden videre til Læringsløp.
 */
export function themeHref(courseRunId: string, moduleId: string): string {
  return `/student/courses/${courseRunId}/temaer/${moduleId}`;
}

/**
 * Et tema er ferdig når alle obligatoriske aktiviteter i det er fullført. Et
 * tema uten obligatoriske aktiviteter er ferdig når alt i det er gjort.
 */
export function moduleDone(module: StudentLearningModule): boolean {
  if (module.totalCount > 0) return module.completedCount >= module.totalCount;
  return (
    module.activities.length > 0 &&
    module.activities.every((activity) => activity.completed)
  );
}

/** Eksternt pensum som deltakeren har tilgang til nå. */
export function opensExternally(activity: StudentLearningActivity): boolean {
  return activity.externalUrl !== null && activity.access.state === "open";
}

/** Låsegrunnen hører hjemme der låsen vises, ikke bare på aktivitetssiden. */
export function lockReason(activity: StudentLearningActivity): string | null {
  if (activity.access.state !== "locked") return null;
  const missing = activity.access.missing.map((item) => item.title);
  if (missing.length === 0) return null;
  return `Fullfør ${missing.join(" og ")} først`;
}

/**
 * Det eneste som sies i tekst ved siden av haken: tilstander der ballen ligger
 * et annet sted enn hos deltakeren, eller der noe må gjøres på nytt. «Klar»
 * og «Ikke startet» sier haken alene.
 */
/** Eksamen: bestått, til vurdering, ikke bestått eller hvem som registrerer. */
export function examNote(activity: StudentLearningActivity): string | null {
  if (!activity.exam) return null;
  const outcome = submissionOutcome(
    activity.completed,
    activity.submissionState,
  );
  if (outcome === "done") return "Bestått";
  if (outcome === "pending_review") return "Til vurdering";
  if (outcome === "failed" || outcome === "revision_required") {
    return "Ikke bestått";
  }
  return activity.exam.registeredByTeacher
    ? "Registreres av Golfforbundet"
    : null;
}

export function activityNote(activity: StudentLearningActivity): string | null {
  if (activity.exam) {
    const note = examNote(activity);
    return note === "Bestått" ? null : note;
  }
  // Vedtaket avgjøres av den delte rangstigen, og rangeres før lås: studenten
  // har levert, og «Låst» ville skjult at ballen ligger hos læreren.
  const outcome = submissionOutcome(
    activity.completed,
    activity.submissionState,
  );
  if (outcome === "pending_review") return "Til vurdering";
  if (outcome === "revision_required") {
    return activity.activityType === "assignment"
      ? "Ikke bestått"
      : "Må utbedres";
  }
  if (outcome === "failed") return "Ikke bestått";
  if (outcome === "done") return null;
  if (activity.access.state === "locked") return lockReason(activity) ?? "Låst";
  return null;
}

export function activityHref(
  learningPath: StudentLearningPathView,
  activity: StudentLearningActivity,
): string {
  if (opensExternally(activity)) {
    return `/student/courses/${learningPath.courseRunId}/activities/${activity.id}/open`;
  }

  if (
    activity.completionMode === "quiz_pass" &&
    activity.access.state === "open"
  ) {
    return `/student/quiz/${activity.id}`;
  }

  if (
    activity.activityType === "assignment" &&
    activity.access.state === "open"
  ) {
    return withCourseScope(
      `/student/assignments/${activity.id}`,
      learningPath.courseRunId,
    );
  }

  if (
    activity.activityType === "practice" &&
    activity.access.state === "open"
  ) {
    return practiceHref(learningPath.courseRunId);
  }

  return `/student/courses/${learningPath.courseRunId}/activities/${activity.id}`;
}

/** Praksissiden for kurset, eventuelt rett til ett krav eller én del. */
export function practiceHref(courseRunId: string, anchor?: string): string {
  const base = `/student/practice?kurs=${encodeURIComponent(courseRunId)}`;
  return anchor ? `${base}#${anchor}` : base;
}

/** Ankeret på praksissiden for en hake i læringsløpet. */
export function practiceTickAnchor(tickId: string): string {
  if (tickId === "total") return "teller";
  if (tickId.startsWith("velg-")) return "valgfrie";
  return `krav-${tickId}`;
}
