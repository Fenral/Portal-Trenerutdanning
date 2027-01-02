import Link from "next/link";
import type { ReactNode } from "react";

import { ContactLinks } from "@/components/ui/ContactLinks";
import { Button } from "@/components/ui/Button";
import {
  ChoiceField,
  SelectField,
  TextField,
  TextareaField,
} from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { Progress } from "@/components/ui/Progress";
import { Status } from "@/components/ui/Status";
import { pageTitle } from "@/lib/brand";

import styles from "./page.module.css";

export const metadata = { title: pageTitle("Designsystem") };

const COLORS = [
  ["Hovedfarge", "--nivaa-primary"],
  ["Hovedfarge, lys", "--nivaa-primary-soft"],
  ["Tekst", "--nivaa-on-surface"],
  ["Støttetekst", "--nivaa-text-muted"],
  ["Kant rundt felt", "--nivaa-border-control"],
  ["Skillelinje", "--nivaa-border"],
  ["Flate", "--nivaa-surface-subtle"],
  ["Gull", "--nivaa-accent"],
  ["Meny", "--nivaa-sidebar"],
] as const;

function Part({
  children,
  id,
  rule,
  title,
}: Readonly<{ children: ReactNode; id: string; rule: string; title: string }>) {
  return (
    <section aria-labelledby={id} className={styles.part}>
      <div>
        <h2 id={id}>{title}</h2>
        <p className={styles.rule}>{rule}</p>
      </div>
      <div className={styles.example}>{children}</div>
    </section>
  );
}

/** Alle felles komponenter i alle tilstander. Det som ikke står her, finnes ikke. */
export default function DesignSystemPage() {
  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className="nivaa-text-link" href="/">
        Til portalen
      </Link>
      <h1>Designsystem</h1>

      <Part
        id="farger"
        rule="Fargene settes ett sted, i temaet."
        title="Farger"
      >
        <ul className={styles.colors} role="list">
          {COLORS.map(([name, token]) => (
            <li key={token}>
              <span
                aria-hidden="true"
                className={styles.swatch}
                style={{ background: `var(${token})` }}
              />
              {name}
            </li>
          ))}
        </ul>
      </Part>

      <Part
        id="knapper"
        rule="Ett eller to ord. Én hovedknapp per side."
        title="Knapper"
      >
        <div className={styles.row}>
          <Button priority="primary">Hovedknapp</Button>
          <Button priority="secondary">Vanlig</Button>
          <Button priority="quiet">Stille</Button>
        </div>
        <div className={styles.row}>
          <Button disabled priority="primary">
            Av
          </Button>
          <Button disabled>Av</Button>
          <Button data-color="danger" priority="secondary">
            Slett
          </Button>
          <Button data-color="neutral" data-density="compact">
            I en rad
          </Button>
        </div>
      </Part>

      <Part
        id="felt"
        rule="Ledetekst over, hjelp og feil under. Feilen sier hva man gjør."
        title="Skjemafelt"
      >
        <div className={styles.fields}>
          <TextField label="Tekst" name="text" />
          <TextField
            defaultValue="Losby GK"
            hint="Står på diplomet."
            label="Med hjelp"
            name="hint"
          />
          <TextField
            defaultValue="ola@"
            error="Skriv hele e-postadressen."
            label="Med feil"
            name="error"
          />
          <TextField defaultValue="Låst" disabled label="Av" name="off" />
          <SelectField label="Valg" name="select">
            <option>Trener 1</option>
            <option>Trener 2</option>
            <option>Trener 3</option>
          </SelectField>
          <TextField label="Dato" name="date" type="date" />
          <TextField label="Fil" name="file" type="file" />
          <TextareaField label="Lang tekst" name="long" rows={3} />
        </div>
      </Part>

      <Part
        id="valg"
        rule="Hele linjen kan trykkes på, 44 px høy."
        title="Avkryssing"
      >
        <div className={styles.row}>
          <ChoiceField defaultChecked name="a">
            På
          </ChoiceField>
          <ChoiceField name="b">Av</ChoiceField>
          <ChoiceField disabled name="c">
            Låst
          </ChoiceField>
        </div>
        <div className={styles.row}>
          <ChoiceField defaultChecked name="r" type="radio" value="1">
            Dette
          </ChoiceField>
          <ChoiceField name="r" type="radio" value="2">
            Eller dette
          </ChoiceField>
        </div>
      </Part>

      <Part
        id="kontakt"
        rule="Nummer og adresse er lenker. Bare når personen har sagt ja."
        title="Kontaktinfo"
      >
        <ContactLinks
          email="liv@example.com"
          name="Liv Trener"
          phone="912 34 567"
        />
      </Part>

      <Part
        id="status"
        rule="Ikon, ord og farge sier det samme. Aldri bare farge."
        title="Status"
      >
        <div className={styles.row}>
          <Status tone="success">I rute</Status>
          <Status tone="warning">Litt bak</Status>
          <Status tone="error">Må følges opp</Status>
          <Status tone="info">Til vurdering</Status>
          <Status tone="neutral">Ikke startet</Status>
        </div>
      </Part>

      <Part
        id="meldinger"
        rule="Svar på noe brukeren gjorde. Feil på ett felt står ved feltet."
        title="Meldinger"
      >
        <Notice tone="success">Lagret.</Notice>
        <Notice role="note" tone="danger">
          Kunne ikke lagre. Prøv igjen.
        </Notice>
        <Notice role="note" tone="warning">
          Kan ikke angres.
        </Notice>
        <Notice role="note" tone="info">
          Kurset starter 5. februar.
        </Notice>
      </Part>

      <Part
        id="tabell"
        rule="Rader på 44 til 56 px. Tynne linjer, ingen ramme rundt."
        title="Tabell"
      >
        <div className={styles.scroll}>
          <table className="ds-table" data-hover>
            <thead>
              <tr>
                <th scope="col">Navn</th>
                <th scope="col">Status</th>
                <th scope="col">Pensum</th>
                <th scope="col">Eksamen</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Kari Nordmann</th>
                <td>
                  <Status tone="success">I rute</Status>
                </td>
                <td>4 av 11</td>
                <td>
                  <Button data-color="neutral" data-density="compact">
                    Åpne
                  </Button>
                </td>
              </tr>
              <tr>
                <th scope="row">Ola Nordmann</th>
                <td>
                  <Status tone="warning">Litt bak</Status>
                </td>
                <td>1 av 11</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </Part>

      <Part
        id="rader"
        rule="Hele raden er knappen. Navnet har ikke understrek."
        title="Rader"
      >
        <ul className="nivaa-row-list" role="list">
          {["Trener 1", "Trener 2"].map((name) => (
            <li key={name}>
              <a className={`nivaa-row-button ${styles.rowLink}`} href="#rader">
                {name}
              </a>
            </li>
          ))}
        </ul>
      </Part>

      <Part
        id="sammenslatt"
        rule="For det man sjelden trenger. Aldri en advarsel."
        title="Sammenslått"
      >
        <details className="ds-details">
          <summary>Lukket</summary>
          <div>Innholdet ligger ett klikk inn.</div>
        </details>
        <details className="ds-details" open>
          <summary>Åpen</summary>
          <div>Innholdet ligger ett klikk inn.</div>
        </details>
      </Part>

      <Part
        id="fremdrift"
        rule="Prosent for helheten, «7 av 11» for en del."
        title="Fremdrift"
      >
        <Progress label="Ikke startet" value={0} />
        <Progress label="Underveis" value={62} />
        <Progress label="Fullført" value={100} />
      </Part>

      <Part
        id="laster"
        rule="Vises mens siden hentes. Står stille ved redusert bevegelse."
        title="Laster"
      >
        <span aria-hidden="true" className="ds-skeleton" />
        <span aria-hidden="true" className="ds-skeleton" />
      </Part>
    </main>
  );
}
