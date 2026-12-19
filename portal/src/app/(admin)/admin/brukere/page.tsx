import Link from "next/link";

import { requireAdministratorActor } from "@/features/access/accounts/actor";
import { listPeople } from "@/features/access/accounts/list-people";
import { pageTitle } from "@/lib/brand";

import { isLoginMailConfigured } from "@/features/access/accounts/login-mail";

import { UserAdministration } from "./UserAdministration";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Brukere"),
};

export const dynamic = "force-dynamic";

type UsersPageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function UsersPage({ searchParams }: UsersPageProps) {
  // Layouten er ikke en tilgangssperre: siden kan hentes uten at layouten
  // rendres på nytt. Siden bekrefter derfor selv at brukeren er admin.
  const { adminClient } = await requireAdministratorActor();
  const parameters = await searchParams;
  const query = firstValue(parameters.q).slice(0, 80);
  const rawCourse = firstValue(parameters.kurs);
  const courseRunId = uuidPattern.test(rawCourse) ? rawCourse : "";
  const page = Math.max(
    0,
    Number.parseInt(firstValue(parameters.side), 10) || 0,
  );

  const { people, courses, hasMore } = await listPeople(adminClient, {
    query,
    courseRunId: courseRunId || undefined,
    page,
  });

  const pageLink = (target: number) => {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (courseRunId) search.set("kurs", courseRunId);
    if (target > 0) search.set("side", String(target));
    const suffix = search.toString();
    return suffix ? `/admin/brukere?${suffix}` : "/admin/brukere";
  };

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <h1>Brukere</h1>
        <p>
          Legg til utdanningsansvarlige, kurslærere og deltakere, og lag
          innlogging. Hver person får en personlig lenke og lager passordet sitt
          selv. Brukernavnet er alltid e-postadressen.
        </p>
        <p>
          {isLoginMailConfigured()
            ? "Lenkene sendes på e-post med en gang, og vises også her."
            : "E-post fra portalen er ikke satt opp ennå. Lenkene vises her, og du sender dem selv."}
        </p>
      </header>

      <UserAdministration
        courses={courses}
        filter={{ query, courseRunId }}
        people={people}
      />

      {page > 0 || hasMore ? (
        <nav aria-label="Sider" className={styles.pager}>
          {page > 0 ? <Link href={pageLink(page - 1)}>Forrige</Link> : <span />}
          <span>Side {page + 1}</span>
          {hasMore ? <Link href={pageLink(page + 1)}>Neste</Link> : <span />}
        </nav>
      ) : null}
    </main>
  );
}
