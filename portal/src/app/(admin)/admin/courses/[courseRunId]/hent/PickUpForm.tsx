"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/Button";
import { ChoiceField, TextField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { Status } from "@/components/ui/Status";
import type { PickUpCandidate } from "@/features/courses/pick-up";
import { countLabel } from "@/lib/plural";

import { pickUpAction, type PickUpState } from "./actions";
import styles from "./hent.module.css";

const dayFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

function Result({
  courseRunId,
  state,
}: Readonly<{ courseRunId: string; state: NonNullable<PickUpState> }>) {
  return (
    <>
      {state.picked > 0 ? (
        <Notice tone="success">
          {countLabel(state.picked, "deltaker", "deltakere")} er hentet opp, med
          alt som er godkjent.{" "}
          <Link href={`/admin/courses/${courseRunId}`}>Se kurset</Link>
        </Notice>
      ) : null}
      {state.leftBehind.length > 0 ? (
        <Notice tone="warning">
          Noe er byttet ut siden sist og må tas på nytt:
          <ul className={styles.results}>
            {state.leftBehind.map((item) => (
              <li key={item.name}>
                {item.name}: {item.titles.join(", ")}
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {state.failed.length > 0 ? (
        <Notice tone="danger">
          Ikke hentet opp:
          <ul className={styles.results}>
            {state.failed.map((item) => (
              <li key={item.name}>
                {item.name} {item.reason}.
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}
    </>
  );
}

/** Kryss av én eller flere, gruppert etter kurset de gikk på. */
export function PickUpForm({
  candidates,
  courseRunId,
}: Readonly<{
  candidates: readonly PickUpCandidate[];
  courseRunId: string;
}>) {
  const [state, action, pending] = useActionState(pickUpAction, null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [search, setSearch] = useState("");

  const open = candidates.filter((candidate) => !candidate.blocked);
  const blocked = candidates.filter((candidate) => candidate.blocked);
  // Det som er hentet opp, er borte fra lista og telles ikke lenger.
  const selected = open.filter(({ enrollmentId }) => chosen.has(enrollmentId));
  const needle = search.trim().toLocaleLowerCase("nb-NO");
  const shown = open.filter((candidate) =>
    `${candidate.name} ${candidate.club ?? ""} ${candidate.courseLabel}`
      .toLocaleLowerCase("nb-NO")
      .includes(needle),
  );
  const groups = [...Map.groupBy(shown, ({ courseRunId: id }) => id)];

  function choose(ids: readonly string[], checked: boolean) {
    setChosen((previous) => {
      const next = new Set(previous);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return (
    <>
      {state ? <Result courseRunId={courseRunId} state={state} /> : null}
      {open.length === 0 ? (
        <p>Ingen fra tidligere kurs kan hentes opp.</p>
      ) : (
        <form action={action} className={styles.form}>
          <input name="courseRunId" type="hidden" value={courseRunId} />
          {/* Valgte som søket skjuler, sendes også med. */}
          {selected.map(({ enrollmentId }) => (
            <input
              key={enrollmentId}
              name="enrollmentId"
              type="hidden"
              value={enrollmentId}
            />
          ))}
          <div className={styles.toolbar}>
            <TextField
              fieldClassName={styles.search}
              hideLabel
              label="Søk etter navn, klubb eller kurs"
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                // Enter i søket skal ikke hente opp noen.
                if (event.key === "Enter") event.preventDefault();
              }}
              placeholder="Søk"
              type="search"
              value={search}
            />
            <Button
              disabled={pending || selected.length === 0}
              priority="primary"
              type="submit"
            >
              Hent opp{selected.length > 0 ? ` (${selected.length})` : ""}
            </Button>
          </div>
          {groups.length === 0 ? <p>Ingen treff.</p> : null}
          {groups.map(([id, people]) => {
            const ids = people.map(({ enrollmentId }) => enrollmentId);
            return (
              <fieldset className={styles.group} key={id}>
                <legend>{people[0].courseLabel}</legend>
                {people.length > 1 ? (
                  <ChoiceField
                    checked={ids.every((item) => chosen.has(item))}
                    fieldClassName={styles.all}
                    onChange={(event) => choose(ids, event.target.checked)}
                  >
                    <span>
                      Velg alle
                      <span className="nivaa-sr-only">
                        {" "}
                        fra {people[0].courseLabel}
                      </span>
                    </span>
                  </ChoiceField>
                ) : null}
                {people.map((candidate) => (
                  <ChoiceField
                    checked={chosen.has(candidate.enrollmentId)}
                    fieldClassName={styles.person}
                    key={candidate.enrollmentId}
                    onChange={(event) =>
                      choose([candidate.enrollmentId], event.target.checked)
                    }
                  >
                    <span className={styles.who}>
                      <strong>{candidate.name}</strong>
                      {candidate.club ? <small>{candidate.club}</small> : null}
                    </span>
                    <span className={styles.missing}>
                      <span className="nivaa-sr-only">Mangler: </span>
                      {candidate.missing}
                      {candidate.openUntil ? (
                        <small>
                          Kan levere på det gamle kurset til{" "}
                          {dayFormat.format(new Date(candidate.openUntil))}
                        </small>
                      ) : null}
                    </span>
                    <span className={styles.marks}>
                      {candidate.quit ? (
                        <Status tone="neutral">Sluttet</Status>
                      ) : null}
                      {candidate.failed.length > 0 ? (
                        <Status tone="error">Strøket på tredje forsøk</Status>
                      ) : null}
                    </span>
                  </ChoiceField>
                ))}
              </fieldset>
            );
          })}
        </form>
      )}
      {blocked.length > 0 ? (
        <details className="ds-details">
          <summary>Kan ikke hentes opp ({blocked.length})</summary>
          <ul className={styles.blocked}>
            {blocked.map((candidate) => (
              <li key={candidate.enrollmentId}>
                <strong>{candidate.name}</strong>
                <small>
                  {candidate.courseLabel}. {candidate.blocked}.
                </small>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
