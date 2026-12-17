# Kjøre portalen lokalt

Arbeidsflyten: endringer prøves først mot en lokal database og en dev-server på
din egen maskin. Demoen på Vercel (`trenerloftet-demo`, region arn1) oppdateres
bare når du sier «ut med det».

## Én gang

1. Slå på virtualisering i BIOS (Intel VT-x / «Intel Virtualization Technology»).
   Docker Desktop starter ikke uten.
2. Installer og start Docker Desktop, og vent til motoren står som «running».
3. Fra `portal/`: `corepack pnpm install`

Supabase CLI ligger i prosjektet (`devDependencies`), og pnpm kommer via
`corepack`, så ingen av dem må installeres globalt.

## Hver gang

Fra `portal/` i PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\lokal-db.ps1
corepack pnpm dev --port 3100
```

Skriptet starter Supabase i Docker, kjører alle migrasjonene og `seed.sql`,
legger inn demodataene fra `supabase/demo/` (Trener 3-utstilling, Trener 2-pensum,
arbeidskrav, samlingsrute, praksis) og skriver `.env.development.local` med
lokale nøkler. Next.js leser den filen foran `.env.local`, så `pnpm dev` går mot
den lokale databasen. Slett filen for å gå mot skydatabasen igjen.

Å kjøre skriptet på nytt nullstiller den lokale databasen til samme utgangspunkt.

| Hva                             | Adresse                          |
| ------------------------------- | -------------------------------- |
| Appen                           | http://127.0.0.1:3100            |
| Logg inn som en rolle           | http://127.0.0.1:3100/test-login |
| Supabase Studio (tabeller, SQL) | http://127.0.0.1:54323           |
| E-post sendt lokalt             | http://127.0.0.1:54324           |

Stopp containerne: `powershell -ExecutionPolicy Bypass -File scripts\lokal-db.ps1 -Stopp`

## Ny migrasjon

1. Legg filen i `supabase/migrations/` med et nytt tidsstempel.
2. Kjør `scripts\lokal-db.ps1` på nytt, og sjekk i appen.
3. `corepack pnpm test:rls` kjører databasetestene (pgTAP) lokalt.

Demodatabasen i skyen har en annen migrasjonshistorikk enn filnavnene her (en
catchup-migrasjon), så `supabase db push` mot den skal ikke brukes. Migrasjoner
dit legges inn bevisst, én om gangen.
