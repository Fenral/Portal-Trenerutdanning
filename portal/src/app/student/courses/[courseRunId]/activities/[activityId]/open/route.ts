import { NextResponse } from "next/server";

import {
  completeActivity,
  SupabaseActivityCompletionRepository,
} from "@/features/learning/complete-activity";
import { chapterUrl } from "@/features/learning/pensum-chapters";
import { loadStudentActivity } from "@/features/learning/student-learning-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type RouteContext = Readonly<{
  params: Promise<{ courseRunId: string; activityId: string }>;
}>;

/**
 * Åpner eksternt pensum: registrerer at deltakeren har åpnet det, og sender
 * videre til pensumsiden. Adressen leses fra databasen, aldri fra URL-en, så
 * ruten kan ikke brukes til å sende noen til en vilkårlig side. ?del= velger
 * bare blant kapitlene vi kjenner på den siden.
 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { courseRunId, activityId } = await context.params;
  const client = await createSupabaseServerClient();
  const result = await loadStudentActivity(client, courseRunId, activityId);

  if (!result) {
    return new NextResponse(null, { status: 404 });
  }

  const { activity, learningPath } = result;
  const activityPath = `/student/courses/${learningPath.courseRunId}/activities/${activity.id}`;

  // Låst eller uten ekstern adresse: aktivitetssiden forklarer hvorfor.
  if (activity.access.state === "locked" || !activity.externalUrl) {
    return NextResponse.redirect(new URL(activityPath, request.url));
  }

  if (!activity.completed) {
    try {
      await completeActivity(
        {
          activityId: activity.id,
          contentRevisionId: null,
          enrollmentId: learningPath.enrollmentId,
        },
        { repository: new SupabaseActivityCompletionRepository(client) },
      );
    } catch {
      // Et fullført kurs tar ikke imot nye registreringer. Pensumet skal
      // likevel kunne leses, så feilen stopper ikke videresendingen.
    }
  }

  const target = chapterUrl(
    activity.externalUrl,
    new URL(request.url).searchParams.get("del"),
  );
  return NextResponse.redirect(target, {
    headers: { "Cache-Control": "no-store" },
  });
}
