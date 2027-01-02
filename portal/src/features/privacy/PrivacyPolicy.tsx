import { BRAND_NAME, BRAND_OWNER } from "@/lib/brand";

import { PRIVACY_VERSION } from "./policy";

/**
 * Selve teksten, brukt både på den åpne siden og der brukeren bekrefter at hen har lest.
 * Innholdet er et utkast som må gjennomgås av NGF før ekte deltakere inviteres.
 */
export function PrivacyPolicy() {
  return (
    <>
      <p>
        {BRAND_NAME} er portalen {BRAND_OWNER} (NGF) bruker for å gjennomføre
        trenerutdanningen. Her står det hvilke opplysninger vi lagrer om deg,
        hvorfor, og hvilke rettigheter du har.
      </p>

      <h2>Hvem er ansvarlig</h2>
      <p>
        {BRAND_OWNER} er behandlingsansvarlig. Har du spørsmål, skriver du til{" "}
        <a href="mailto:post@golfforbundet.no">post@golfforbundet.no</a>.
      </p>

      <h2>Hva vi lagrer</h2>
      <ul>
        <li>Navn, e-postadresse, telefonnummer og golfklubb.</li>
        <li>
          Kjønn og fødselsår, fordi NGF rapporterer gjennomført utdanning til
          Norges idrettsforbund.
        </li>
        <li>Hvilke kurs du er påmeldt, og oppmøtet ditt på samlingene.</li>
        <li>
          Det du gjør i portalen: fullførte temaer, svar på kontrollspørsmål,
          praksistimer, og eksamen med filer du laster opp.
        </li>
        <li>Vurderinger og tilbakemeldinger fra kurslærerne dine.</li>
        <li>Meldinger du sender og mottar i portalen.</li>
        <li>Diplomer du har fått, og hvilke kurs du har fullført.</li>
        <li>
          Navn og e-post til kontaktpersonen din, og til den i klubben som
          meldte deg på.
        </li>
        <li>
          Tidspunkt for innlogging og en logg over endringer, for sikkerhet og
          feilsøking.
        </li>
      </ul>

      <h2>Hvorfor vi lagrer det</h2>
      <p>
        Opplysningene brukes til å gjennomføre og dokumentere utdanningen du er
        påmeldt: følge opp progresjonen din, vurdere arbeidet ditt, føre
        oppmøte, utstede diplom og rapportere fullført utdanning. Grunnlaget er
        avtalen du inngår når du melder deg på kurset.
      </p>

      <h2>Hvem som ser opplysningene</h2>
      <ul>
        <li>Du ser dine egne opplysninger.</li>
        <li>Kurslærerne ser deltakerne på kursene de har ansvar for.</li>
        <li>
          Deltakerne ser navn, e-post og mobilnummer til kurslærerne på kurset
          sitt, og til undervisere som har sagt ja til det.
        </li>
        <li>Utdanningsansvarlige i NGF ser alle kurs og deltakere.</li>
      </ul>
      <p>
        Opplysningene selges ikke og brukes ikke til markedsføring. Andre
        deltakere ser ikke arbeidet ditt eller resultatene dine.
      </p>

      <h2>Hvor det lagres</h2>
      <p>
        Opplysningene lagres hos NGFs leverandører av database og drift.
        Databasen ligger i EU/EØS (Sverige). All trafikk til portalen er
        kryptert.
      </p>

      <h2>Hvor lenge</h2>
      <p>
        Når du er ferdig, beholder vi et arkiv over hvem som har fullført hvilke
        kurs, med navn, klubb, e-post og telefon. Vi trenger det for å kunne
        dokumentere utdanningen din, også mange år senere.
      </p>
      <p>
        Ber du om det, sletter vi e-posten og telefonnummeret ditt, og
        kontaktinfoen til kontaktpersonen din og klubben. Da kan du ikke lenger
        logge inn. At du har fullført kurset, blir stående.
      </p>

      <h2>Rettighetene dine</h2>
      <p>
        Du kan be om innsyn i hva som er lagret om deg, få rettet feil og be om
        sletting. Du kan også klage til Datatilsynet hvis du mener opplysningene
        behandles i strid med regelverket.
      </p>

      <p>
        <small>Versjon {PRIVACY_VERSION}</small>
      </p>
    </>
  );
}
