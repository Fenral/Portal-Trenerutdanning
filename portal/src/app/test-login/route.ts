import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { resolveTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { resolveTestLogin } from "@/features/access/test-login";
import { loadStudentIdentity } from "@/features/content/student-data";
import { withCourseScope } from "@/features/courses/my-courses";
import {
  DEMO_CELEBRATION_COOKIE,
  DEMO_PHASE_COOKIE,
  phaseForAlias,
} from "@/features/demo/phase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Rollebytte i demoen uten passord: serveren lager en engangs innloggingslenke
 * for demobrukeren og løser den inn med en gang. Demobrukerne trenger dermed
 * ikke et kjent, felles passord, og passordet som står i seed-filen i det
 * offentlige repoet kan byttes ut i den hostede databasen uten at demoen
 * slutter å virke.
 */
export async function GET(request: Request): Promise<never> {
  const { searchParams } = new URL(request.url);
  const alias = searchParams.get("as");
  const resolution = resolveTestLogin(isDemoMode(), () => alias);

  if (resolution.status !== "allowed") {
    notFound();
  }

  const admin = createSupabaseAdminClient();
  const supabase = await createSupabaseServerClient();

  // En ny lenke for samme bruker gjør den forrige ugyldig. Bytter to faner
  // (eller to parallelle tester) til samme rolle samtidig, kan lenken vår
  // være brukt opp før vi løser den inn; da prøver vi på nytt.
  let signedIn = false;
  for (let attempt = 0; attempt < 3 && !signedIn; attempt += 1) {
    const link = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: resolution.email,
    });
    const tokenHash = link.data?.properties?.hashed_token;
    if (link.error || !tokenHash) continue;

    const { error } = await supabase.auth.verifyOtp({
      type: "magiclink",
      token_hash: tokenHash,
    });
    signedIn = !error;
  }

  if (!signedIn) {
    notFound();
  }

  // Demomenyen viser hvilket tidspunkt i studiet som er valgt (før start
  // eller midt i). Bare et visningsvalg; tilgang styres av innloggingen.
  const phase = phaseForAlias(alias);
  const cookieStore = await cookies();
  cookieStore.set(DEMO_PHASE_COOKIE, phase, {
    path: "/",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
  });
  // «Fullført»: feiringen på Hjem vises igjen etter hvert bytte, så den kan
  // vises fram flere ganger. Hjem fjerner cookien når den er vist.
  if (phase === "completed") {
    cookieStore.set(DEMO_CELEBRATION_COOKIE, "1", {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 10,
    });
  }

  redirect(
    await landingPath(
      supabase,
      resolution.destination,
      Number(searchParams.get("niva")) || null,
    ),
  );
}

/**
 * Lærersidene krever ?kurs=. Settes det her, lander kurslæreren rett på riktig
 * adresse i stedet for at siden sender videre i nettleseren etter innlasting.
 * En student på flere nivåer lander på kurset for nivået som ble valgt.
 */
async function landingPath(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  destination: string,
  level: number | null,
): Promise<string> {
  if (destination.startsWith("/student") && level) {
    const { courses } = await loadStudentIdentity(supabase);
    const course = courses.find((candidate) => candidate.level === level);
    return course ? withCourseScope(destination, course.id) : destination;
  }
  if (!destination.startsWith("/teacher")) return destination;
  const scope = await resolveTeacherCourseScope(supabase);
  return scope.run ? withTeacherScope(destination, scope.run.id) : destination;
}
