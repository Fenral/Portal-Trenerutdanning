import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * To oppgaver, begge før siden rendres:
 *
 * 1. Fornye Supabase-sesjonen. Serverkomponenter kan ikke skrive cookies, så
 *    uten dette blir et fornyet token aldri lagret, og brukeren kastes ut når
 *    det første tokenet utløper (etter en time).
 * 2. Sende besøkende uten sesjon til innloggingen i stedet for en 404.
 *    Dette er bare en snarvei: tilgangen avgjøres fortsatt i hver layout og
 *    av RLS i databasen.
 */
const PROTECTED_PREFIXES = ["/student", "/teacher", "/admin", "/editor"];
const LOGIN_PATH = "/logg-inn";

function isDemoMode(): boolean {
  return (
    process.env.DEMO_MODE === "true" ||
    (process.env.NODE_ENV !== "production" &&
      process.env.E2E_TEST_MODE === "true")
  );
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let response = NextResponse.next({ request });

  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const cookie of cookiesToSet) {
          request.cookies.set(cookie.name, cookie.value);
        }
        response = NextResponse.next({ request });
        for (const cookie of cookiesToSet) {
          response.cookies.set(cookie.name, cookie.value, cookie.options);
        }
        for (const [name, value] of Object.entries(headers ?? {})) {
          response.headers.set(name, value);
        }
      },
    },
  });

  // Må kalles rett etter at klienten er laget: det er dette kallet som
  // fornyer tokenet og utløser `setAll` over.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (!user && isProtected && !isDemoMode()) {
    const destination = request.nextUrl.clone();
    destination.pathname = LOGIN_PATH;
    destination.search = "";
    return NextResponse.redirect(destination);
  }

  return response;
}

export const config = {
  matcher: [
    // Alt unntatt statiske filer, bilder og cron-ruten (som har egen nøkkel).
    "/((?!_next/static|_next/image|favicon.ico|api/cron|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?)$).*)",
  ],
};
