import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  hasAcceptedPrivacy,
  PRIVACY_ACCEPT_PATH,
  PRIVACY_PATH,
} from "@/features/privacy/policy";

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
const PROTECTED_PREFIXES = ["/student", "/teacher", "/admin"];
const LOGIN_PATH = "/logg-inn";
const CHANGE_PASSWORD_PATH = "/bytt-passord";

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

  // Engangspassord må byttes før noe annet i portalen kan brukes, også
  // rutehåndterere og serverhandlinger som ikke går gjennom en layout.
  if (
    user?.app_metadata?.must_change_password === true &&
    pathname !== CHANGE_PASSWORD_PATH &&
    // Siden der passordet lages, lenker til personvernerklæringen.
    pathname !== PRIVACY_PATH &&
    // En ny personlig lenke skal kunne åpnes selv om en halvferdig
    // innlogging ligger igjen i nettleseren.
    pathname !== "/ny-tilgang"
  ) {
    const destination = request.nextUrl.clone();
    destination.pathname = CHANGE_PASSWORD_PATH;
    destination.search = "";
    const redirectResponse = NextResponse.redirect(destination);
    for (const cookie of response.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    return redirectResponse;
  }

  // Personvernerklæringen må være lest før portalen kan brukes. Sidene
  // sender selv videre fra layouten (da følger adressefeltet med). Her
  // stoppes det layoutene ikke ser: serverhandlinger og andre skrivekall.
  const isWrite = request.method !== "GET" && request.method !== "HEAD";
  if (
    user &&
    isProtected &&
    isWrite &&
    !isDemoMode() &&
    !hasAcceptedPrivacy(user)
  ) {
    const destination = request.nextUrl.clone();
    destination.pathname = PRIVACY_ACCEPT_PATH;
    destination.search = "";
    const redirectResponse = NextResponse.redirect(destination);
    for (const cookie of response.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    return redirectResponse;
  }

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
    "/((?!_next/static|_next/image|favicon.ico|api/cron|api/webhooks|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?)$).*)",
  ],
};
