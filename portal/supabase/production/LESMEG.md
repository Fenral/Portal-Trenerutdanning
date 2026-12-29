# Produksjonsdatabase: innhold uten personer

Filene her fyller en ny, tom produksjonsdatabase med det portalen trenger for
å brukes, og ingenting om personer. Demodataene (`../seed.sql` og `../demo/`)
skal **ikke** kjøres i produksjon.

## Rekkefølge

1. Kjør alle migrasjonene i `../migrations/` (f.eks. `supabase db push`).
   Ikke kjør `seed.sql`.
2. `innhold.sql` – kjøres som den er.
3. `forste-admin.sql` – bytt først de tre `FYLL_INN`-verdiene øverst (navn,
   e-post, engangspassord på 12–72 tegn). Ikke legg filen med ekte verdier i
   git.
4. `kontroll.sql` – alle rader skal vise `ok`, og siste rad
   «SUM: kontroller som feilet» skal være 0. Kjør den før portalen tas i bruk.

Alle tre kjøres som rollen `postgres`, i SQL-editoren i Supabase eller med
`psql -v ON_ERROR_STOP=1 -f <fil>`. De bruker ikke superbrukerrettigheter og
slår ikke av triggere.

## Hva filene gjør

| Fil                  | Innhold                                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `innhold.sql`        | Systemprofilen, de tre kursmalene (Trener 1–3) og ett malkurs per nivå med publisert læringsløp. Generert, skal ikke redigeres for hånd.                                           |
| `forste-admin.sql`   | Første utdanningsansvarlige: innlogging med e-post og engangspassord, profil, konto og global administratorrolle. Passordet må byttes ved første innlogging.                       |
| `kontroll.sql`       | Kontrollerer at databasen ikke har persondata eller demospor, at fremmednøklene holder, og at `copy_learning_path` gir et likt, publisert løp fra hvert malkurs. Endrer ingenting. |
| `generer-innhold.py` | Lager `innhold.sql` på nytt fra en lokal demodatabase. Fremgangsmåten står øverst i skriptet.                                                                                      |

## Malkursene

| Nivå     | Kurs-id                                | Tittel                          | Læringsløp               |
| -------- | -------------------------------------- | ------------------------------- | ------------------------ |
| Trener 1 | `b1010000-0000-0000-0000-000000000005` | Trener 1 · mal (sted «Malkurs») | 4 temaer, 11 aktiviteter |
| Trener 2 | `b1020000-0000-0000-0000-000000000001` | Trener 2 · mal                  | 6 temaer, 23 aktiviteter |
| Trener 3 | `b1030000-0000-0000-0000-000000000001` | Trener 3 · mal                  | 5 temaer, 18 aktiviteter |

Nye kurs får læringsløpet sitt herfra når «Kopier læringsløpet» står avkrysset
i «Ny kursgjennomføring». Portalen kopierer fra det nyeste kurset på nivået
med publisert løp, så når det finnes ekte kurs, kopieres det fra dem. Ikke
meld på deltakere i malkursene, og ikke slett dem.

Med malkursene følger: samlingene (12) og samlingsprogrammet (13 punkter),
fordi temaene viser til samlingsnummer og sidene viser løpet per samling;
kontrollspørsmål, eksamener med tre frister, praksiskrav og tempoplanen for
Trener 3. Samlingene har datoene og stedene fra demoen (2026–2027), også «Fana
GK» på Trener 1. De kopieres ikke til nye kurs, og fristene flyttes med
kursstarten.

Systemprofilen «Trenerutdanning (system)»
(`c0000000-0000-0000-0000-00000000aaaa`, `system@trenerutdanning.invalid`)
står som oppretter av malinnholdet. Den har ingen innlogging og ingen roller.

## Bevisst utelatt

- Alle personer: innlogginger, profiler, kontoer, roller, påmeldinger,
  fremdrift, oppmøte, innleveringer og vurderinger, praksislogg og veiledere,
  quizforsøk, meldinger, tavleinnlegg, eksamensresultater, kursbevis,
  invitasjoner, revisjonsspor, varsler og sammenslåinger.
- De andre demokursene.
- Eksempelinnholdet på Trener 3: tre leksjoner med fordypning, kunnskapsprøven,
  «Planlegg en inkluderende golføkt», «Analyse av egen treningsøkt» og filene
  som hører til (besluttet av Sivert 27.12.2026). Demoen beholder dem.
- Praktisk informasjon til samlingene (`course_session_notes`): teksten gjaldt
  to konkrete demosamlinger.
- Filer i Storage. Malkursene har ingen egne filer; pensumet er lenker.

## Kjente svakheter

- **Kontrollspørsmålene er utkast** og ikke faglig godkjent.
- **Systemprofilen er synlig** under Brukere og i kurslederlista i «Ny
  kursgjennomføring». Ikke velg den som kursleder.
- `innhold.sql` legger bare til det som mangler. Den retter ikke rader som er
  endret, og oppdaterer ikke et løp som allerede er publisert.
