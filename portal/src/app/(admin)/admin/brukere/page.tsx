import Link from "next/link";

import { requireAdministratorActor } from "@/features/access/accounts/actor";
import {
  listPeople,
  parsePeopleFilter,
  peopleFilterHref,
  PEOPLE_PAGE_SIZE,
} from "@/features/access/accounts/list-people";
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

export default async function UsersPage({ searchParams }: UsersPageProps) {
  // Layouten er ikke en tilgangssperre: siden kan hentes uten at layouten
  // rendres på nytt. Siden bekrefter derfor selv at brukeren er admin.
  const { adminClient } = await requireAdministratorActor();
  const filter = parsePeopleFilter(await searchParams);
  const { people, courses, total } = await listPeople(adminClient, filter);

  const pageCount = Math.max(1, Math.ceil(total / PEOPLE_PAGE_SIZE));
  const first = total === 0 ? 0 : (filter.page - 1) * PEOPLE_PAGE_SIZE + 1;
  const last = Math.min(total, filter.page * PEOPLE_PAGE_SIZE);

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
        <p>
          Vil du se fremdrift for deltakere per nivå, område eller klubb? Bruk{" "}
          <Link href="/admin/deltakere">Deltakere</Link>.
        </p>
      </header>

      <UserAdministration
        courses={courses}
        filter={filter}
        people={people}
        summary={
          total === 0
            ? ""
            : total <= PEOPLE_PAGE_SIZE
              ? `${total} ${total === 1 ? "person" : "personer"}`
              : `Viser ${first}–${last} av ${total} personer`
        }
      />

      {pageCount > 1 ? (
        <nav aria-label="Sider i brukerlista" className={styles.pager}>
          {filter.page > 1 ? (
            <Link href={peopleFilterHref(filter, { page: filter.page - 1 })}>
              <span aria-hidden="true">←</span> Forrige
            </Link>
          ) : (
            <span />
          )}
          <span aria-current="page">
            Side {Math.min(filter.page, pageCount)} av {pageCount}
          </span>
          {filter.page < pageCount ? (
            <Link href={peopleFilterHref(filter, { page: filter.page + 1 })}>
              Neste <span aria-hidden="true">→</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </main>
  );
}
