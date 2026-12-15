import {
  courseMeta,
  levelLabel,
  nextSessionEvent,
  type CourseSessionInput,
  type MyCourseEvent,
} from "./my-courses";

export type TeacherCourseCard = Readonly<{
  courseRunId: string;
  levelLabel: string;
  title: string;
  meta: string;
  nextEvent: MyCourseEvent | null;
  /** Kjøringen lærerflatene viser akkurat nå. */
  selected: boolean;
}>;

export type TeacherCoursesInput = Readonly<{
  runs: readonly Readonly<{
    id: string;
    title: string;
    templateId: string;
    locationName: string | null;
    startsOn: string;
    endsOn: string;
  }>[];
  templates: readonly Readonly<{ id: string; level: number }>[];
  sessions: readonly CourseSessionInput[];
  selectedRunId: string | null;
}>;

/**
 * Lærerens kursvelger. Samme kortform som studentens, men uten progresjon —
 * læreren har ikke en egen fremdrift i kurset.
 */
export function buildTeacherCourses(
  input: TeacherCoursesInput,
  now: Date,
): readonly TeacherCourseCard[] {
  const levelByTemplate = new Map(
    input.templates.map((template) => [template.id, template.level]),
  );

  return input.runs.map((run) => {
    const level = levelByTemplate.get(run.templateId) ?? 0;
    return {
      courseRunId: run.id,
      levelLabel: level > 0 ? levelLabel(level) : "Kurs",
      title: run.title,
      meta: courseMeta(run, now),
      nextEvent: nextSessionEvent(run.id, input.sessions, now),
      selected: run.id === input.selectedRunId,
    };
  });
}
