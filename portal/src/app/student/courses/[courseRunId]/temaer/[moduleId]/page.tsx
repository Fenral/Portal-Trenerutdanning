import { notFound, redirect } from "next/navigation";

import { ThemeView } from "@/features/learning/ThemeView";
import { pensumHref } from "@/features/learning/activity-links";
import { pensumModule } from "@/features/learning/pensum";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string; moduleId: string }>;
}>;

async function loadTheme(courseRunId: string, moduleId: string) {
  const client = await createSupabaseServerClient();
  const learningPath = await loadStudentLearningPath(client, courseRunId);
  const theme =
    learningPath?.modules.find((candidate) => candidate.id === moduleId) ??
    null;
  return learningPath && theme ? { learningPath, module: theme } : null;
}

export async function generateMetadata({ params }: PageProps) {
  const { courseRunId, moduleId } = await params;
  const theme = await loadTheme(courseRunId, moduleId);
  return { title: pageTitle(theme?.module.title ?? "Tema") };
}

export default async function StudentThemePage({ params }: PageProps) {
  const { courseRunId, moduleId } = await params;
  const theme = await loadTheme(courseRunId, moduleId);
  if (!theme) notFound();
  // Pensum åpnes i Læringsløp. Egen side har bare temaer med andre krav.
  if (pensumModule(theme.module)) redirect(pensumHref(courseRunId, moduleId));

  return <ThemeView learningPath={theme.learningPath} module={theme.module} />;
}
