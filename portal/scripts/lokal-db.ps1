# Lokal database for portalen: Supabase i Docker med alle migrasjoner og demodata.
#
# Bruk (fra portal/):
#   powershell -ExecutionPolicy Bypass -File scripts\lokal-db.ps1          # start + nullstill + demodata
#   powershell -ExecutionPolicy Bypass -File scripts\lokal-db.ps1 -Stopp   # stopp containerne
#
# Skriptet rører aldri demodatabasen i skyen. Det skriver .env.development.local,
# som Next.js leser foran .env.local når du kjører `pnpm dev`. Slett den filen
# for å kjøre dev-serveren mot skydatabasen igjen.

param([switch]$Stopp)

$ErrorActionPreference = "Stop"
$portal = Split-Path -Parent $PSScriptRoot
Set-Location $portal

function Invoke-Supabase {
  & corepack pnpm exec supabase @args
  if ($LASTEXITCODE -ne 0) { throw "supabase $($args -join ' ') feilet ($LASTEXITCODE)" }
}

if ($Stopp) {
  Invoke-Supabase stop
  return
}

docker info --format "{{.ServerVersion}}" *> $null
if ($LASTEXITCODE -ne 0) {
  throw "Docker kjører ikke. Start Docker Desktop og vent til motoren er grønn."
}

Write-Host "1/4 Starter lokal Supabase (første gang lastes bildene ned, det tar noen minutter)"
Invoke-Supabase start

Write-Host "2/4 Nullstiller databasen: alle migrasjoner + seed.sql"
Invoke-Supabase db reset

# Demodata i den rekkefølgen filene forutsetter hverandre (se «Krever» i hver fil).
$demo = @(
  "20260831_trener3_showcase.sql",
  "20261215_trener2_pensum.sql",
  "20261216_trener2_arbeidskrav.sql",
  "20261216_trener2_samlingsrute.sql",
  "20261216_praksis_arbeidskrav.sql",
  "20261217_demostudent_alle_nivaer.sql",
  "20261218_tavle.sql",
  "20261218_trener1_pensum.sql",
  "20261218_studieplan_eksamen.sql",
  "20261219_samlingsprogram.sql",
  "20261219_trener1_steder.sql",
  "20261219_kurssteder_adresser.sql",
  "20261220_trener1_begreper.sql",
  "20261220_trener3_pensum.sql",
  "20261220_for_studiestart.sql",
  "20261220_fullfort_kull.sql",
  "20261222_selma_oppmote.sql",
  "20261222_trener3_fredag_sondag.sql",
  "20261227_trener2_fredag_sondag.sql"
)
$container = "supabase_db_portal"
Write-Host "3/4 Legger inn demodata"
foreach ($fil in $demo) {
  Write-Host "    $fil"
  # docker cp + psql -f, så æøå ikke går gjennom PowerShell-pipen.
  docker cp "supabase\demo\$fil" "${container}:/tmp/$fil" | Out-Null
  docker exec $container psql -q -U postgres -d postgres -v ON_ERROR_STOP=1 -f "/tmp/$fil"
  if ($LASTEXITCODE -ne 0) { throw "Demodata feilet: $fil" }
}

Write-Host "4/4 Skriver .env.development.local"
$status = @{}
foreach ($linje in (& corepack pnpm exec supabase status -o env)) {
  if ($linje -match '^([A-Z_]+)="?(.*?)"?$') { $status[$Matches[1]] = $Matches[2] }
}
$publishable = if ($status.PUBLISHABLE_KEY) { $status.PUBLISHABLE_KEY } else { $status.ANON_KEY }
$secret = if ($status.SECRET_KEY) { $status.SECRET_KEY } else { $status.SERVICE_ROLE_KEY }
if (-not $status.API_URL -or -not $publishable -or -not $secret) {
  throw "Fant ikke URL og nøkler i `supabase status -o env`."
}
$cron = [guid]::NewGuid().ToString("N")
@"
# Skrevet av scripts/lokal-db.ps1. Peker dev-serveren på lokal Supabase.
# Slett filen for å kjøre mot skydatabasen fra .env.local igjen.
NEXT_PUBLIC_SUPABASE_URL=$($status.API_URL)
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$publishable
SUPABASE_SECRET_KEY=$secret
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3100
DEMO_MODE=true
E2E_DEMO_PASSWORD=Nivaa-demo-2026!
NOTIFICATIONS_TRANSPORT=json
CRON_SECRET=$cron
"@ | Set-Content -Encoding ascii .env.development.local

Write-Host ""
Write-Host "Ferdig. Start appen med:  corepack pnpm dev --port 3100"
Write-Host "  App:            http://127.0.0.1:3100"
Write-Host "  Test-login:     http://127.0.0.1:3100/test-login"
Write-Host "  Supabase Studio: $($status.STUDIO_URL)"
Write-Host "  E-post (Mailpit): $($status.INBUCKET_URL)$($status.MAILPIT_URL)"
