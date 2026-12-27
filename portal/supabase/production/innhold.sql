-- Innhold for en ny, tom produksjonsdatabase: kursmaler, ett malkurs per
-- nivå med publisert læringsløp, og én systemprofil. Ingen personer.
--
-- GENERERT FIL – ikke rediger for hånd. Laget av generer-innhold.py fra den
-- lokale demodatabasen (supabase db reset = migrasjoner + seed.sql, deretter
-- filene i supabase/demo/ i rekkefølgen fra scripts/lokal-db.ps1):
--
--   python3 supabase/production/generer-innhold.py > supabase/production/innhold.sql
--
-- Hver referanse til en person (created_by, published_by, bound_by,
-- uploaded_by) er byttet til systemprofilen c0000000-0000-0000-0000-00000000aaaa.
--
-- Kjøres som rollen postgres på en database der alle migrasjonene er kjørt og
-- seed.sql IKKE er kjørt. Trygg å kjøre flere ganger: rader som finnes fra før
-- blir stående urørt (on conflict do nothing), og moduler/aktiviteter legges
-- bare inn mens læringsløpet fortsatt er kladd.

begin;

-- Systemprofilen eier malinnholdet. Den har ingen innlogging og ingen roller.
insert into public.profiles (id, display_name, normalized_email)
values ('c0000000-0000-0000-0000-00000000aaaa', 'Trenerutdanning (system)', 'system@trenerutdanning.invalid')
on conflict do nothing;

-- course_templates: 3 rader
insert into public.course_templates (id, code, title, level, created_at)
select
  v.id::uuid,
  v.code::text,
  v.title::text,
  v.level::smallint,
  v.created_at::timestamp with time zone
from (values
  ('a1000000-0000-0000-0000-000000000001', 'T1', 'Trener 1', '1', '2026-12-27 10:45:09.109087+00'),
  ('a1000000-0000-0000-0000-000000000002', 'T2', 'Trener 2', '2', '2026-12-27 10:45:09.109087+00'),
  ('a1000000-0000-0000-0000-000000000003', 'T3', 'Trener 3', '3', '2026-12-27 10:45:09.109087+00')
) as v (id, code, title, level, created_at)
on conflict do nothing;

-- course_runs: 3 rader
insert into public.course_runs (id, template_id, title, start_year, location_name, starts_on, ends_on, status, created_at, location_address, location_lat, location_lng, arrangement_id)
select
  v.id::uuid,
  v.template_id::uuid,
  v.title::text,
  v.start_year::smallint,
  v.location_name::text,
  v.starts_on::date,
  v.ends_on::date,
  v.status::text,
  v.created_at::timestamp with time zone,
  v.location_address::text,
  v.location_lat::double precision,
  v.location_lng::double precision,
  v.arrangement_id::text
from (values
  ('b1010000-0000-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000001', 'Trener 1 · mal', '2026', 'Malkurs', '2026-04-24', '2026-09-13', 'active', '2026-12-27 10:45:09.109087+00', 'Vestre Rå 82, 5239 Rådal', '60.2905', '5.3118', null),
  ('b1020000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', 'Trener 2 · mal', '2026', 'Miklagard GK', '2026-03-20', '2026-09-20', 'active', '2026-12-27 10:45:09.109087+00', 'Væringvegen 24, 2040 Kløfta', '60.0734', '11.1743', null),
  ('b1030000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000003', 'Trener 3 · mal', '2026', null, '2026-02-15', '2027-03-21', 'active', '2026-12-27 10:45:09.109087+00', null, null, null, null)
) as v (id, template_id, title, start_year, location_name, starts_on, ends_on, status, created_at, location_address, location_lat, location_lng, arrangement_id)
on conflict do nothing;

-- course_sessions: 12 rader
insert into public.course_sessions (id, course_run_id, title, starts_at, ends_at, location_text, sort_order, session_type, is_required)
select
  v.id::uuid,
  v.course_run_id::uuid,
  v.title::text,
  v.starts_at::timestamp with time zone,
  v.ends_at::timestamp with time zone,
  v.location_text::text,
  v.sort_order::smallint,
  v.session_type::text,
  v.is_required::boolean
from (values
  ('f1010000-0000-0000-0005-000000000001', 'b1010000-0000-0000-0000-000000000005', 'Samling 1', '2026-04-24 07:00:00+00', '2026-04-26 14:00:00+00', 'Fana GK', '1', 'regular', 'true'),
  ('f1010000-0000-0000-0005-000000000002', 'b1010000-0000-0000-0000-000000000005', 'Ungdomsdriven', '2026-07-01 07:00:00+00', '2026-07-03 14:00:00+00', 'Hafjell GK', '2', 'youth_drive', 'false'),
  ('f1010000-0000-0000-0005-000000000003', 'b1010000-0000-0000-0000-000000000005', 'Samling 2', '2026-09-12 07:00:00+00', '2026-09-13 14:00:00+00', 'Fana GK', '3', 'regular', 'true'),
  ('f1020000-0000-0000-0000-000000000001', 'b1020000-0000-0000-0000-000000000001', 'Samling 1', '2026-03-20 12:00:00+00', '2026-03-22 15:00:00+00', 'Elverum / Terningen Arena', '1', 'regular', 'true'),
  ('f1020000-0000-0000-0000-000000000002', 'b1020000-0000-0000-0000-000000000001', 'Samling 2', '2026-05-01 07:00:00+00', '2026-05-03 14:00:00+00', 'Elverum Golfklubb', '2', 'regular', 'true'),
  ('f1020000-0000-0000-0000-000000000003', 'b1020000-0000-0000-0000-000000000001', 'Samling 3', '2026-09-18 07:00:00+00', '2026-09-20 14:00:00+00', 'Elverum Golfklubb', '3', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000001', 'b1030000-0000-0000-0000-000000000001', 'Samling 1', '2026-02-13 08:00:00+00', '2026-02-15 15:00:00+00', 'I forlengelse av fellessamling 1', '1', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000002', 'b1030000-0000-0000-0000-000000000001', 'Samling 2', '2026-03-13 08:00:00+00', '2026-03-15 15:00:00+00', null, '2', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000003', 'b1030000-0000-0000-0000-000000000001', 'Samling 3', '2026-05-08 07:00:00+00', '2026-05-10 14:00:00+00', null, '3', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000004', 'b1030000-0000-0000-0000-000000000001', 'Samling 4', '2026-09-18 07:00:00+00', '2026-09-20 14:00:00+00', 'I forlengelse av fellessamling 2', '4', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000005', 'b1030000-0000-0000-0000-000000000001', 'Samling 5', '2027-02-05 08:00:00+00', '2027-02-07 15:00:00+00', 'I forbindelse med fellessamling 3', '5', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000006', 'b1030000-0000-0000-0000-000000000001', 'Samling 6', '2027-03-19 08:00:00+00', '2027-03-21 15:00:00+00', null, '6', 'regular', 'true')
) as v (id, course_run_id, title, starts_at, ends_at, location_text, sort_order, session_type, is_required)
on conflict do nothing;

-- media_assets: 0 rader

-- content_items: 0 rader

-- content_revisions: 0 rader

-- resource_items: 0 rader

-- resource_revisions: 0 rader

-- learning_paths: 3 rader
insert into public.learning_paths (id, course_run_id, title, status, created_by, created_at, published_by, published_at)
select
  v.id::uuid,
  v.course_run_id::uuid,
  v.title::text,
  v.status::learning_path_status,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.published_by::uuid,
  v.published_at::timestamp with time zone
from (values
  ('a1a00000-0000-0000-0000-000000000005', 'b1010000-0000-0000-0000-000000000005', 'Trener 1 · praksis', 'draft', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.173435+00', null, null),
  ('a2a00000-0000-0000-0000-000000000002', 'b1020000-0000-0000-0000-000000000001', 'Trener 2 · pensum', 'draft', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', null, null),
  ('a3000000-0000-0000-0000-000000000001', 'b1030000-0000-0000-0000-000000000001', 'Trener 3 · 2026–2027', 'draft', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:10:00+00', null, null)
) as v (id, course_run_id, title, status, created_by, created_at, published_by, published_at)
on conflict do nothing;

-- modules: 15 rader
insert into public.modules (id, learning_path_id, title, description, sort_order, before_session_number)
select
  v.id::uuid,
  v.learning_path_id::uuid,
  v.title::text,
  v.description::text,
  v.sort_order::smallint,
  v.before_session_number::smallint
from (values
  ('a1b10000-0000-0000-0000-000000000001', 'a1a00000-0000-0000-0000-000000000005', 'Treneren og spilleren', 'Leses før samling 1. Rollen din som trener, og hvordan barn og unge vokser og utvikler seg.', '1', '1'),
  ('a1b10000-0000-0000-0000-000000000002', 'a1a00000-0000-0000-0000-000000000005', 'Golfteknikk', 'Leses før samling 1. Årsak og virkning i balltreffet: retning, skru og høyde.', '2', '1'),
  ('a1b10000-0000-0000-0000-000000000003', 'a1a00000-0000-0000-0000-000000000005', 'Impact', 'Leses før samling 2. Hvordan du bygger øvelser som trener både golf og Life Skills.', '3', '2'),
  ('a1b10000-0000-0000-0000-000000000005', 'a1a00000-0000-0000-0000-000000000005', 'Praksis i klubb', 'Praksis i egen klubb etter samling 1. Føres økt for økt i portalen.', '4', null),
  ('a2b10000-0000-0000-0000-000000000001', 'a2a00000-0000-0000-0000-000000000002', 'Golfteknikk', 'Leses før samling 1. Grunnlaget for arbeidet med balltreff og sving på samlingen.', '1', '1'),
  ('a2b10000-0000-0000-0000-000000000002', 'a2a00000-0000-0000-0000-000000000002', 'Spilleren og treningen', 'Leses før samling 2. Juniorenes utvikling og hvordan treningen bygges opp.', '2', '2'),
  ('a2b10000-0000-0000-0000-000000000003', 'a2a00000-0000-0000-0000-000000000002', 'Banen', 'Leses før samling 3. Strategi og valg på banen.', '3', '3'),
  ('a2b10000-0000-0000-0000-000000000004', 'a2a00000-0000-0000-0000-000000000002', 'Helse og verdier', 'Kan leses når som helst i løpet av kurset. Erstatter e-læringene fra NIF og Antidoping Norge.', '4', null),
  ('a2b10000-0000-0000-0000-000000000005', 'a2a00000-0000-0000-0000-000000000002', 'Eksamen', 'Eksamenene vurderes til godkjent eller ikke godkjent. Du har tre forsøk på hver.', '5', null),
  ('a2b10000-0000-0000-0000-000000000006', 'a2a00000-0000-0000-0000-000000000002', 'Praksis i klubb', 'Praksis med egen gruppe gjennom sesongen: plan før sesongstart, gjennomføring mellom samling 1 og 2, evaluering før samling 3.', '6', null),
  ('a3100000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', 'Praksis', 'Registrering og godkjenning av praksistimer.', '3', null),
  ('a3b20000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'Ballflukt og treff', 'Leses før samling 1. Ballen fra treffet til den ligger stille: treffpunkt, spinn, landing og lien.', '6', '1'),
  ('a3b20000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000001', 'Leddene og grepet', 'Leses før samling 2. Hva leddene i armene gjør med køllebladet, og hvordan grepet setter dem.', '7', '2'),
  ('a3b20000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', 'Tall og belastning', 'Leses før samling 3. Hvordan du leser tallene til en spiller, og styrer belastningen uke for uke.', '8', '3'),
  ('a3b10000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'Eksamen', 'Eksamenene vurderes til godkjent eller ikke godkjent. Du har tre forsøk på hver.', '10', null)
) as v (id, learning_path_id, title, description, sort_order, before_session_number)
where exists (
  select 1 from public.learning_paths as lop
  where lop.id = v.learning_path_id::uuid and lop.status = 'draft'
)
on conflict do nothing;

-- activities: 52 rader
insert into public.activities (id, learning_path_id, module_id, title, description, activity_type, completion_mode, content_item_id, required, weight, sort_order, external_url, learning_objectives)
select
  v.id::uuid,
  v.learning_path_id::uuid,
  v.module_id::uuid,
  v.title::text,
  v.description::text,
  v.activity_type::learning_activity_type,
  v.completion_mode::activity_completion_mode,
  v.content_item_id::uuid,
  v.required::boolean,
  v.weight::integer,
  v.sort_order::smallint,
  v.external_url::text,
  v.learning_objectives::text[]
from (values
  ('a1c20000-0000-0000-0000-000000000001', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000001', 'Trenerrollen', 'Rollen som trener for unge golfspillere: relasjonen og de fem F-ene, kommunikasjon og tilbakemelding, en attraktiv treningshverdag med 7 av 10, og konkurranser. Erstatter NIFs e-læringer Trenerrollen og Relasjon.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-1/pensum/trenerrollen/', '{"Beskrive trenerens roller og hvorfor relasjonen til spilleren kommer først.","Bruke 7 av 10 til å justere vanskelighetsgraden i økta.","Legge til rette for konkurranser som øvingsarena etter barneidrettsbestemmelsene."}'),
  ('a1c30000-0000-0000-0000-000000000001', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Trenerrollen', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a1c20000-0000-0000-0000-000000000002', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000001', 'Aldersrelatert trening 1', 'Skjelettet, musklene, utholdenhet og motorikk hos barn og unge, med vekstspurt og relativ alder: samme årgang, ulik kropp. Erstatter NIFs e-læring Aldersrelatert trening 1.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-1/pensum/aldersrelatert-1/', '{"Forklare hvordan vekst og modning påvirker trening i barne- og ungdomsårene.","Tilpasse belastningen til spillere i vekstspurten.","Bruke kunnskap om motorisk utvikling i planleggingen av økter."}'),
  ('a1c30000-0000-0000-0000-000000000002', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Aldersrelatert trening 1', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a1c20000-0000-0000-0000-000000000005', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000002', 'Begreper', 'De sju Trackman-begrepene på Trener 1, hvert med en figur av det ekte 7-jernet.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-1/pensum/begreper/', '{"Kjenne face angle, club path, face to path, launch direction, launch angle, dynamic loft og attack angle."}'),
  ('a1c30000-0000-0000-0000-000000000005', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Begreper', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a1c20000-0000-0000-0000-000000000003', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000002', 'Ballfluktslovene', 'Retning og høyde i ballflukten: face angle, club path, face to path, spin axis, dynamic loft, attack angle og launch angle, med levende modeller fra motoren.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-1/pensum/ballfluktslovene/', '{"Forstå årsak og virkning i balltreffet: hvordan face angle, club path, dynamic loft og attack angle skaper retning, skru og høyde."}'),
  ('a1c30000-0000-0000-0000-000000000003', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Ballfluktslovene', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a1c20000-0000-0000-0000-000000000004', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000003', 'Impact', 'NGFs trenerveileder Impact: ferdighetsnivå, blokk og random, og press som tre tannhjul på samme øvelse, de fem Life Skills med film, og en hel økt på treningsgreenen.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-1/pensum/impact/', '{"Velge én Life Skill og bygge en øvelse som krever den.","Justere ferdighetsnivå, blokk og random, og press hver for seg.","Skape fokus med oppmerkingen, ikke med ord."}'),
  ('a1c30000-0000-0000-0000-000000000004', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000003', 'Kontrollspørsmål: Impact', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a1c50000-0000-0000-0000-000000000005', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000005', 'Praksis i klubb', '45 timer praksis, med to obligatoriske arbeidskrav og minst to valgfrie.', 'practice', 'practice_approved', null, 'true', '1', '1', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000001', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000001', 'D-plane', 'Balltreffet i tre dimensjoner: D-plane, spin axis, spin loft, treffpunkt og Trackman-tallene. Bygger på Ballfluktslovene (T1).', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-2/pensum/d-plane/', '{"Lese balltreffet i tre dimensjoner og vite hva du ser etter på Trackman."}'),
  ('a2c30000-0000-0000-0000-000000000001', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: D-plane', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000002', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000001', 'Svinggeometri', 'Swing plane, swing direction, low point, svingsenter og ballposisjon: hvordan buen gir club path og attack angle, og hvordan det påvirker balltreffet.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-2/pensum/svinggeometri/', '{"Forstå hvordan svinggeometrien henger sammen og bestemmer club path og attack angle, og hvordan den påvirker balltreffet."}'),
  ('a2c30000-0000-0000-0000-000000000002', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Svinggeometri', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000003', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Juniorgolf', 'Utviklingstrappen, hvor norske juniorer står i dag og hva som skal til i trening, starttider og kostnader.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-2/pensum/juniorgolf/', '{"Lese og forklare utviklingstrappens kategorier og handicapintervaller for alderen 9 til 19 år.","Bruke datagrunnlaget om norske juniorer til å beskrive nåsituasjonen og hvorfor andelen på kurven endrer seg med alderen.","Regne på behov for trening, starttider og kostnader ut fra anbefalt progresjon."}'),
  ('a2c30000-0000-0000-0000-000000000003', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Juniorgolf', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000004', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Treningslære og kroppen', 'Treningsprinsippene, belastning og restitusjon, arbeidskrav og kapasitet, og kroppen i arbeid: muskler, nerver, sirkulasjon og energi. Første del av NIFs Aldersrelatert trening 2.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-2/pensum/treningslaere-og-kroppen/', '{"Forklare treningsprinsippene og forholdet mellom belastning og restitusjon.","Beskrive hvordan muskel-, nerve- og sirkulasjonssystemet og energiomsetningen virker ved trening."}'),
  ('a2c30000-0000-0000-0000-000000000004', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Treningslære og kroppen', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000005', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Trening av egenskapene', 'Kondisjon og utholdenhet med intensitetssoner og øktmodeller, muskelstyrke, hurtighet og spenst. Andre del av NIFs Aldersrelatert trening 2.', 'lesson', 'reach_end', null, 'false', '1', '5', 'https://trenerloypa.vercel.app/trener-2/pensum/trening-av-egenskapene/', '{"Velge intensitet og øktmodell ut fra alder og mål.","Forklare prinsippene for trening av muskelstyrke, hurtighet og spenst hos unge."}'),
  ('a2c30000-0000-0000-0000-000000000005', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Trening av egenskapene', null, 'quiz', 'quiz_pass', null, 'true', '1', '6', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000006', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000003', 'Banestrategi', 'Slagmønsteret på banen: ett slag, mønsteret, PEI og 80 %-ellipsen, lengde, bias og sikte, og hva det gjør med forventet score. Levende figurer fra banestrategimotoren.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-2/pensum/banestrategi/', '{"Forklare at et slag er ett utfall fra et mønster, og lese mønsteret som PEI og 80 %-ellipse.","Se hvordan lengde, bias og sikte flytter og former mønsteret på hullet.","Velge kølle og siktelinje ut fra forventet score, ikke ut fra det beste slaget."}'),
  ('a2c30000-0000-0000-0000-000000000006', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000003', 'Kontrollspørsmål: Banestrategi', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000007', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Sunn idrett for trenere', 'Vekst og utvikling, matkultur i idrettsmiljøet, for lite energi og REDs, spiseforstyrrelser og trenerens rolle i forebygging og bekymringssamtalen. Erstatter NIFs e-læring Sunn idrett for trenere.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-2/pensum/sunn-idrett/', '{"Kjenne tegn på lav energitilgjengelighet og spiseforstyrrelser.","Vite hva treneren skal gjøre ved bekymring, og hva som ikke er trenerens oppgave."}'),
  ('a2c30000-0000-0000-0000-000000000007', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Sunn idrett for trenere', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000008', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Idrettsernæring 1', 'Idrettsernæringspyramiden, nok og variert mat, de tre B-ene og måltidsrytme for unge golfspillere. Erstatter NIFs e-læring Idrettsernæring 1.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-2/pensum/idrettsernaering-1/', '{"Forklare grunnmuren i idrettsernæring for unge spillere.","Hjelpe spillerne å planlegge måltider rundt skole og trening."}'),
  ('a2c30000-0000-0000-0000-000000000008', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Idrettsernæring 1', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000009', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Idrettsernæring 2', 'Mat rundt trening og på turneringsdagen, kosttilskudd, energidrikk og tegn på nok energi. Erstatter NIFs e-læring Idrettsernæring 2.', 'lesson', 'reach_end', null, 'false', '1', '5', 'https://trenerloypa.vercel.app/trener-2/pensum/idrettsernaering-2/', '{"Gi råd om mat før, under og etter trening og på en turneringsdag.","Vurdere kosttilskudd og energidrikk kritisk."}'),
  ('a2c30000-0000-0000-0000-000000000009', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Idrettsernæring 2', null, 'quiz', 'quiz_pass', null, 'true', '1', '6', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000010', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Ren Utøver', 'Antidopingreglene, dopinglisten og legemidler, dopingkontrollen, kosttilskudd, helsekonsekvenser og trenerens ansvar. Erstatter Antidoping Norges e-kurs Ren Utøver.', 'lesson', 'reach_end', null, 'false', '1', '7', 'https://trenerloypa.vercel.app/trener-2/pensum/ren-utover/', '{"Kjenne reglene og trenerens ansvar i antidopingarbeidet.","Vurdere risiko ved legemidler og kosttilskudd sammen med spilleren."}'),
  ('a2c30000-0000-0000-0000-000000000010', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Ren Utøver', null, 'quiz', 'quiz_pass', null, 'true', '1', '8', null, '{}'),
  ('a2c40000-0000-0000-0000-000000000002', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000005', 'D-plane og geometri', 'Lag en video der du presenterer D-plane og svinggeometri.', 'assignment', 'submission_approved', null, 'true', '1', '1', null, '{}'),
  ('a2c40000-0000-0000-0000-000000000003', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000005', 'Periodeplan', 'Lag sammen med utøveren minst to langsiktige mål over to måneder: ett for golfferdigheter og ett for livsferdigheter.', 'assignment', 'submission_approved', null, 'true', '1', '2', null, '{}'),
  ('a2c50000-0000-0000-0000-000000000001', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000006', 'Praksis i klubb', '75 timer praksis, med tre obligatoriske arbeidskrav og minst to valgfrie.', 'practice', 'practice_approved', null, 'true', '1', '1', null, '{}'),
  ('a3200000-0000-0000-0000-000000000005', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000003', 'Praksis i klubb', '90 timer praksis over to sesonger, med fire obligatoriske arbeidskrav og minst tre valgfrie.', 'practice', 'practice_approved', null, 'true', '1', '1', null, '{}'),
  ('a3c40000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'a3b10000-0000-0000-0000-000000000001', 'Demonstration Ability Test (DAT)', 'Demonstrer ulike ballbaner og forklar D-plane, geometri og anatomi. Testen tar ca. 30 minutter og registreres av kurslæreren.', 'assignment', 'submission_approved', null, 'true', '1', '1', null, '{}'),
  ('a3c40000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000001', 'a3b10000-0000-0000-0000-000000000001', 'Årsplan del 1', 'Lag en årsplan sammen med utøveren etter NGFs årsplanmal, basert på utøverens mål, forutsetninger og utviklingsbehov.', 'assignment', 'submission_approved', null, 'true', '1', '2', null, '{}'),
  ('a3c40000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', 'a3b10000-0000-0000-0000-000000000001', 'Årsplan del 2', 'Gjennomfør et strukturert evalueringsmøte med utøveren du har fulgt gjennom året, bygd på årsplanen.', 'assignment', 'submission_approved', null, 'true', '1', '3', null, '{}'),
  ('a3c20000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000001', 'Fra treff til landing', 'Ballen fra treffet til den ligger stille: treffpunkt og gear effect, spin loft-fjellet, spin axis, landing angle og stopping power, og hvilke Trackman-tall som holder inne og ute.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-3/pensum/fra-treff-til-landing/', '{"Forklare hvordan treffpunkt og kølledesign endrer spin rate og spin axis, og hvorfor spin rate ikke øker med spin loft uten grense.","Forklare hvorfor samme face to path gir ulik kurve med ulike køller, og hva som får ballen til å stoppe.","Vurdere hvilke Trackman-tall som kan brukes innendørs og utendørs, og lese spredning foran snitt."}'),
  ('a3c30000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Fra treff til landing', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a3c20000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000001', 'Treffpunkt', 'Hva høyt, lavt, tå- og hæltreff gjør med ballen med jern, driver og putter, hvordan kølledesign endrer det, og hva som flytter treffet.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-3/pensum/treffpunkt/', '{"Lese spredningen på flaten og skille et nivå fra én spiller.","Forklare hva høyt, lavt, tå og hæl gjør med launch angle, spin rate, kurve og lengde, og hvordan kølledesign endrer det (for eksempel hvorfor en hybrid kan være mer ustabil i retning enn et bladet 3-jern).","Forklare hva som får treffet til å flytte seg."}'),
  ('a3c30000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Treffpunkt', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a3c20000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000001', 'Lie', 'Hvordan lien endrer treffet og ballflukten: buen og bakken, oppstillingen i skråning, ballen over og under føttene, måling i skråning, gress mellom flaten og ballen, ballen i gresset og å lese lien.', 'lesson', 'reach_end', null, 'false', '1', '5', 'https://trenerloypa.vercel.app/trener-3/pensum/lie/', '{"Deltakeren kan forklare hvordan lien endrer treffet, og forutsi ballflukten ut fra det."}'),
  ('a3c30000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Lie', null, 'quiz', 'quiz_pass', null, 'true', '1', '6', null, '{}'),
  ('a3c20000-0000-0000-0000-000000000004', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000002', 'Leddene og bladet', 'Hva hvert ledd i venstre arm gjør med køllebladet i treffet, korridoren for én vinkel, og hva som skjer når et ledd er i ytterposisjon. Venstre arm og 7-jernet fra 3D-anatomimodellen.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-3/pensum/leddene-og-bladet/', '{"Si hva hvert ledd i venstre arm gjør med køllebladet når det beveges alene: fleksjon og ekstensjon og ulnar og radial deviasjon i håndleddet, pronasjon og supinasjon i underarmen, rotasjon, abduksjon og adduksjon i skulderen.","Forklare at en korridor er proffenes område for en vinkel, ikke en fasit, og at posisjoner må leses sammen.","Vise at når ett ledd er i ytterposisjon, tar et annet ledd over for å levere bladet."}'),
  ('a3c30000-0000-0000-0000-000000000004', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Leddene og bladet', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a3c20000-0000-0000-0000-000000000005', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000002', 'Grepet', 'Grepet er der leddene starter: tre ledd per hånd, paradokset med samme håndledd fra P1 til P2, og samme face angle med ulike grep.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-3/pensum/grepet/', '{"Forklare at styrken i grepet bæres av tre ledd per hånd, håndleddet, underarmen og skulderen, og ikke bare av hvor hendene ligger på grepet.","Vise hvorfor leddet som gjør grepet sterkt i oppstillingen kan åpne bladet når armen beveges, og hva som må passe sammen for at bladet skal leveres.","Lese et grep på en spiller og si hvilket ledd som gir styrken."}'),
  ('a3c30000-0000-0000-0000-000000000005', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Grepet', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a3c20000-0000-0000-0000-000000000006', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000003', 'Tallene lyver alene', 'Hvorfor ett slag, ett snitt eller én runde sier lite, hvor mange slag som trengs, hva som er flaks og ferdighet, og hvorfor awful shots teller mest.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-3/pensum/statistikk/', '{"Deltakeren kan forklare hvorfor snittet skjuler spredningen (club path ±6 gir snitt 0) og velge snitt, median eller standardavvik etter hva spørsmålet er.","Deltakeren kan si hvor mange slag eller runder som trengs før et tall betyr noe, og skille et enkeltslag innenfor måleusikkerheten fra en tendens over N slag.","Deltakeren kan skille flaks fra ferdighet i en turneringsrunde og forklare hvorfor putting er kategorien som sier minst om nivå over få runder.","Deltakeren kan telle awful shots for en spiller og bruke tallet som mål i en treningsplan."}'),
  ('a3c30000-0000-0000-0000-000000000006', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000003', 'Kontrollspørsmål: Tallene lyver alene', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a3c20000-0000-0000-0000-000000000007', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000003', 'Belastning og skader', 'Skadebildet i golf, hvorfor endringen betyr mer enn mengden, vekstspurten, og en kontrollmetode i tre lag: tak, slagbudsjett og trafikklys.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-3/pensum/belastning/', '{"Beskrive skadebildet i golf: overbelastning framfor uhell, korsryggen først, og forskjellen mellom menn, kvinner og unge elitespillere.","Forklare hvorfor antall timer alene er et dårlig mål på belastning, og hvorfor endringen fra uke til uke og vekstspurten betyr mer enn nivået.","Styre en spillers uke med tre lag: et tak på total trening, et slagbudsjett med grense for økning, og et trafikklys for smerte.","Si hva metoden ikke kan, og når spilleren skal videre til fysioterapeut eller lege."}'),
  ('a3c30000-0000-0000-0000-000000000007', 'a3000000-0000-0000-0000-000000000001', 'a3b20000-0000-0000-0000-000000000003', 'Kontrollspørsmål: Belastning og skader', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}')
) as v (id, learning_path_id, module_id, title, description, activity_type, completion_mode, content_item_id, required, weight, sort_order, external_url, learning_objectives)
where exists (
  select 1 from public.learning_paths as lop
  where lop.id = v.learning_path_id::uuid and lop.status = 'draft'
)
on conflict do nothing;

-- activity_prerequisites: 0 rader

-- question_versions: 110 rader
insert into public.question_versions (id, question_key, version_number, prompt, options, correct_option_id, points, created_by, created_at, published_at)
select
  v.id::uuid,
  v.question_key::text,
  v.version_number::integer,
  v.prompt::text,
  v.options::jsonb,
  v.correct_option_id::text,
  v.points::integer,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.published_at::timestamp with time zone
from (values
  ('a1d00000-0000-0000-0000-000000000001', 't1-trenerrollen-1', '1', 'Hvilke tre roller har du som trener for spillerne?', '[{"id": "a", "label": "Dommer, sjåfør og forelder"}, {"id": "b", "label": "Kunnskapsformidler, verdiformidler og rollemodell"}, {"id": "c", "label": "Instruktør, kaptein og selger"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000002', 't1-trenerrollen-2', '1', 'Hva er de fem F-ene?', '[{"id": "a", "label": "Fag, familie, fritid, fortid og fremtid"}, {"id": "b", "label": "Fart, fokus, form, flyt og forming"}, {"id": "c", "label": "Fair play, fellesskap, fysikk, ferdighet og framgang"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000003', 't1-trenerrollen-3', '1', 'En spiller klarer en øvelse fem av ti ganger. Hva sier 7 av 10?', '[{"id": "a", "label": "Gjør øvelsen vanskeligere"}, {"id": "b", "label": "Behold øvelsen til hun klarer ti av ti"}, {"id": "c", "label": "Gjør øvelsen lettere"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000004', 't1-trenerrollen-4', '1', 'Når når en korreksjon best fram?', '[{"id": "a", "label": "Mens spilleren slår, så hun kan rette det med en gang"}, {"id": "b", "label": "Etter slaget, konkret og om situasjonen, gjerne etter at du har spurt spilleren først"}, {"id": "c", "label": "Etter økta, samlet for hele gruppa"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000005', 't1-trenerrollen-5', '1', 'Til og med hvilket år regnes spillerne som barn i idretten?', '[{"id": "a", "label": "Året de fyller 12 år"}, {"id": "b", "label": "Året de fyller 10 år"}, {"id": "c", "label": "Året de fyller 15 år"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000006', 't1-aldersrelatert-1-1', '1', 'Når kommer vekstspurten, og hvem kommer først?', '[{"id": "a", "label": "I 14 til 18 års alder, guttene i snitt to år før jentene"}, {"id": "b", "label": "I 9 til 14 års alder, jentene i snitt to år før guttene"}, {"id": "c", "label": "Rundt 6 år, likt for jenter og gutter"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000007', 't1-aldersrelatert-1-2', '1', 'En spiller er midt i vekstspurten. Hva er rådet?', '[{"id": "a", "label": "Mer tøying og ekstra aktivitet, så kroppen tilpasser seg den nye lengden"}, {"id": "b", "label": "Øke styrke- og utholdenhetstreningen mens kroppen vokser"}, {"id": "c", "label": "Moderere den totale belastningen og prioritere teknikk, motorikk og mestring"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000008', 't1-aldersrelatert-1-3', '1', 'Hvor kommer det meste av styrkefremgangen hos barn fra?', '[{"id": "a", "label": "Bedre koordinasjon og et nervesystem som aktiverer musklene bedre"}, {"id": "b", "label": "Større muskler"}, {"id": "c", "label": "Flere hurtige muskelfibre"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000009', 't1-aldersrelatert-1-4', '1', 'Hvordan bør utholdenhet trenes for barn?', '[{"id": "a", "label": "Med jevn løping over lang tid"}, {"id": "b", "label": "Med systematisk anaerob trening"}, {"id": "c", "label": "Gjennom lek, der leken og lysten bestemmer intervallene, ikke klokka"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000010', 't1-aldersrelatert-1-5', '1', 'En 14-åring som har truffet godt, treffer plutselig dårlig etter å ha vokst mye. Hva kan det være?', '[{"id": "a", "label": "En hengsleperiode, som er midlertidig"}, {"id": "b", "label": "Tegn på at svingen må bygges om"}, {"id": "c", "label": "Manglende motivasjon"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000011', 't1-ballfluktslovene-1', '1', 'Hva er face angle?', '[{"id": "a", "label": "Retningen køllehodet beveger seg i ved balltreffet"}, {"id": "b", "label": "Retningen bladet peker i balltreffet"}, {"id": "c", "label": "Loftet bladet har i balltreffet"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000012', 't1-ballfluktslovene-2', '1', 'Hvor starter ballen?', '[{"id": "a", "label": "Mellom face angle og club path, nærmest face angle"}, {"id": "b", "label": "Mellom face angle og club path, nærmest club path"}, {"id": "c", "label": "Alltid i retning club path"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000013', 't1-ballfluktslovene-3', '1', 'Bladet peker rett på mål, og club path er −4°. Hva gjør ballen for en høyrehendt spiller?', '[{"id": "a", "label": "Den går rett, fordi bladet peker på mål"}, {"id": "b", "label": "Den skrur til venstre"}, {"id": "c", "label": "Den skrur til høyre, fordi bladet er åpent i forhold til club path"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000014', 't1-ballfluktslovene-4', '1', 'Skaftet lener fram mot mål i treffet. Hva skjer med dynamic loft?', '[{"id": "a", "label": "Det blir mindre enn loftet kølla er laget med"}, {"id": "b", "label": "Det blir større enn loftet kølla er laget med"}, {"id": "c", "label": "Det er uendret"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000015', 't1-ballfluktslovene-5', '1', 'Hvorfor er det lettere å slå rett med en pitching wedge enn med driver?', '[{"id": "a", "label": "Wedgen har mindre face angle"}, {"id": "b", "label": "Driveren går lengre, så de samme gradene gir flere meter til siden"}, {"id": "c", "label": "Wedgen har alltid nøytral club path"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000016', 't1-impact-1', '1', 'Hva er de tre tannhjulene i en øvelse?', '[{"id": "a", "label": "Teknikk, taktikk og strategi"}, {"id": "b", "label": "Les, planlegg og utfør"}, {"id": "c", "label": "Ferdighetsnivå, blokk eller random, og press"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000017', 't1-impact-2', '1', 'Hva er forskjellen på blokk og random trening?', '[{"id": "a", "label": "Blokk er samme sted og mål hver gang og trener utførelsen. Random bytter sted og mål og trener lesing og planlegging"}, {"id": "b", "label": "Blokk er trening alene, random er trening i gruppe"}, {"id": "c", "label": "Blokk er for øvede spillere, random for nybegynnere"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000018', 't1-impact-3', '1', 'Hva er forskjellen på å gjøre og å klare en øvelse?', '[{"id": "a", "label": "Å gjøre er med trener, å klare er uten"}, {"id": "b", "label": "Å gjøre er å slå. Å klare er å måtte lykkes for å kunne gå videre"}, {"id": "c", "label": "Det er to ord for det samme"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000019', 't1-impact-4', '1', 'Hvordan trener du en Life Skill, for eksempel mental utholdenhet?', '[{"id": "a", "label": "Du forklarer spilleren hvorfor ferdigheten er viktig"}, {"id": "b", "label": "Du gir ros hver gang spilleren treffer"}, {"id": "c", "label": "Du designer øvelsen så den krever ferdigheten, og veileder på situasjonene som oppstår"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000020', 't1-impact-5', '1', 'Hvor går skillet på stressnivåskalaen mellom Level 1–2 og Level 3–4?', '[{"id": "a", "label": "Mellom å øve med og å spille mot"}, {"id": "b", "label": "Mellom å trene inne og ute"}, {"id": "c", "label": "Mellom korte og lange slag"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1d00000-0000-0000-0000-000000000021', 't1-begreper-1', '1', 'Hva er club path?', '[{"id": "a", "label": "Retningen bladet peker i balltreffet"}, {"id": "b", "label": "Retningen køllehodet beveger seg i, målt i balltreffet mot mållinjen"}, {"id": "c", "label": "Retningen ballen starter i"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.071958+00', '2026-12-27 10:45:22.071958+00'),
  ('a1d00000-0000-0000-0000-000000000022', 't1-begreper-2', '1', 'Face to path er pluss for en høyrehendt spiller. Hva gjør ballen?', '[{"id": "a", "label": "Den skrur til høyre"}, {"id": "b", "label": "Den skrur til venstre"}, {"id": "c", "label": "Den går rett"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.071958+00', '2026-12-27 10:45:22.071958+00'),
  ('a1d00000-0000-0000-0000-000000000023', 't1-begreper-3', '1', 'Hvor ligger launch direction?', '[{"id": "a", "label": "Mellom face angle og club path, nærmest club path"}, {"id": "b", "label": "Alltid i samme retning som club path"}, {"id": "c", "label": "Mellom face angle og club path, nærmest face angle"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.071958+00', '2026-12-27 10:45:22.071958+00'),
  ('a1d00000-0000-0000-0000-000000000024', 't1-begreper-4', '1', 'Hva er launch angle?', '[{"id": "a", "label": "Retningen ballen starter i, målt mot mållinjen"}, {"id": "b", "label": "Vinkelen ballen starter med, målt mot horisonten"}, {"id": "c", "label": "Loftet bladet har i balltreffet"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.071958+00', '2026-12-27 10:45:22.071958+00'),
  ('a1d00000-0000-0000-0000-000000000025', 't1-begreper-5', '1', 'Attack angle er minus. Hva betyr det?', '[{"id": "a", "label": "Køllehodet beveger seg opp og treffer ballen på vei opp"}, {"id": "b", "label": "Bladet er lukket i balltreffet"}, {"id": "c", "label": "Køllehodet beveger seg ned og treffer ballen på vei ned"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.071958+00', '2026-12-27 10:45:22.071958+00'),
  ('a2d00000-0000-0000-0000-000000000001', 't2-d-plane-1', '1', 'Hva er D-plane?', '[{"id": "a", "label": "Planet skaftet beveger seg i gjennom nedsvingen"}, {"id": "b", "label": "Planet mellom retningen slagflaten peker og retningen køllehodet beveger seg i treffet"}, {"id": "c", "label": "Vinkelen mellom skaftet og bakken i treffet"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000002', 't2-d-plane-2', '1', 'Mer spin loft med samme club speed gir …', '[{"id": "a", "label": "mer spinn, høyere launch og mindre ball speed"}, {"id": "b", "label": "mer spinn, lavere launch og mer ball speed"}, {"id": "c", "label": "mindre spinn, høyere launch og mer ball speed"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000003', 't2-d-plane-3', '1', 'Samme face to path med wedge og driver. Hvilken kølle skrur ballen mest, og hvorfor?', '[{"id": "a", "label": "Wedgen, fordi mer loft gir mer spinn"}, {"id": "b", "label": "De skrur like mye, fordi face to path alene bestemmer kurven"}, {"id": "c", "label": "Driveren, fordi lite spin loft gjør at D-plane vipper mer"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000004', 't2-d-plane-4', '1', 'Skaftet står flatere i treffet enn kølla er laget for, så tåa kommer opp. Hva skjer med slagflaten for en høyrehendt spiller?', '[{"id": "a", "label": "Den peker mer mot venstre, og mest med køller med mye loft"}, {"id": "b", "label": "Den peker mer mot høyre, og mest med køller med lite loft"}, {"id": "c", "label": "Retningen er uendret, bare loftet øker"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000005', 't2-d-plane-5', '1', 'En høyrehendt spiller treffer driveren mot tåa. Face angle og club path er 0°. Hva gjør ballen?', '[{"id": "a", "label": "Den starter til venstre og skrur mot høyre"}, {"id": "b", "label": "Den starter til høyre og skrur tilbake mot venstre"}, {"id": "c", "label": "Den går rett, men kortere"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000006', 't2-svinggeometri-1', '1', 'Hva er low point?', '[{"id": "a", "label": "Punktet der køllehodet treffer ballen"}, {"id": "b", "label": "Det laveste punktet hendene har i nedsvingen"}, {"id": "c", "label": "Det laveste punktet på svingbuen, målt før eller etter ballen"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000007', 't2-svinggeometri-2', '1', 'Kølla treffer ballen før low point. Hva stemmer da?', '[{"id": "a", "label": "Attack angle er negativ og club path positiv"}, {"id": "b", "label": "Attack angle er positiv og club path negativ"}, {"id": "c", "label": "Attack angle og club path er begge null"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000008', 't2-svinggeometri-3', '1', 'Spilleren flytter svingsenteret mot mål uten å flytte ballen. Hva skjer?', '[{"id": "a", "label": "Attack angle blir mer positiv og club path mer negativ"}, {"id": "b", "label": "Attack angle blir mer negativ og club path mer positiv"}, {"id": "c", "label": "Ingenting, fordi buen er den samme"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000009', 't2-svinggeometri-4', '1', 'Hva er forskjellen på swing direction og club path?', '[{"id": "a", "label": "Det er to navn på det samme"}, {"id": "b", "label": "Swing direction måles fra siden, club path ovenfra"}, {"id": "c", "label": "Swing direction er hvor hele buen peker, club path er retningen køllehodet har i treffet"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000010', 't2-svinggeometri-5', '1', 'Svingsenteret flyttes like mye med wedge og med driver. Hva endres mest?', '[{"id": "a", "label": "Attack angle med wedgen og club path med driveren"}, {"id": "b", "label": "Club path med wedgen og attack angle med driveren"}, {"id": "c", "label": "Begge tallene endres like mye med begge køllene"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000011', 't2-juniorgolf-1', '1', 'Hva setter utviklingstrappen opp mot hverandre?', '[{"id": "a", "label": "Antall treningstimer og alder"}, {"id": "b", "label": "Handicap og alder fra 9 til 19 år"}, {"id": "c", "label": "Turneringsresultater og handicap"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000012', 't2-juniorgolf-2', '1', 'Hvor stor andel av juniorene i NGF-registeret lå på eller over utviklingskurven i 2025?', '[{"id": "a", "label": "Under 3 prosent"}, {"id": "b", "label": "Omtrent 13 prosent"}, {"id": "c", "label": "Omtrent en tredjedel"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000013', 't2-juniorgolf-3', '1', 'En junior ligger under utviklingskurven. Hva stemmer?', '[{"id": "a", "label": "Junioren er i faresonen"}, {"id": "b", "label": "Junioren regnes som Talent og toppidrett"}, {"id": "c", "label": "Det er ikke det samme som å være i faresonen"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000014', 't2-juniorgolf-4', '1', 'Hvordan endrer anbefalt trening seg med alderen?', '[{"id": "a", "label": "Den er lik for alle fra 9 til 19 år"}, {"id": "b", "label": "Den øker: flere treningsuker, flere baller og flere runder i uken"}, {"id": "c", "label": "Den går ned når skolen krever mer"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000015', 't2-juniorgolf-5', '1', 'Hvor stor del av starttidene har juniorer under 20 år?', '[{"id": "a", "label": "Omtrent én av 18"}, {"id": "b", "label": "Omtrent én av 3"}, {"id": "c", "label": "Omtrent halvparten"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000016', 't2-treningslaere-og-kroppen-1', '1', 'Hva betyr spesifisitet som treningsprinsipp?', '[{"id": "a", "label": "Alle i gruppa trener likt"}, {"id": "b", "label": "Tren mest mulig variert uten en fast plan"}, {"id": "c", "label": "Tren på det spilleren skal bli god på"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000017', 't2-treningslaere-og-kroppen-2', '1', 'Hva skjer når belastning og restitusjon ikke står i forhold til hverandre?', '[{"id": "a", "label": "For lite hvile gir overtrening, for mye hvile gir liten effekt"}, {"id": "b", "label": "For lite hvile gir raskere framgang"}, {"id": "c", "label": "Hvile betyr lite for unge spillere"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000018', 't2-treningslaere-og-kroppen-3', '1', 'Hva sier prinsippet om progresjon?', '[{"id": "a", "label": "Jo bedre trent spilleren er, desto mindre skal til"}, {"id": "b", "label": "Jo bedre trent spilleren er, desto mer skal til"}, {"id": "c", "label": "Samme trening gir samme framgang uansett nivå"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000019', 't2-treningslaere-og-kroppen-4', '1', 'Når er en muskel sterkest?', '[{"id": "a", "label": "Når den blir kortere mens den arbeider"}, {"id": "b", "label": "Når den holder samme lengde"}, {"id": "c", "label": "Når den bremser, altså blir lengre mens den arbeider"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000020', 't2-treningslaere-og-kroppen-5', '1', 'Hva er hovedgrunnen til at oksygenopptaket øker med trening?', '[{"id": "a", "label": "Hjertets slagvolum øker"}, {"id": "b", "label": "Lungene blir større"}, {"id": "c", "label": "Makspulsen øker"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000021', 't2-trening-av-egenskapene-1', '1', 'Hva er forskjellen på kondisjon og utholdenhet?', '[{"id": "a", "label": "Det er to ord for det samme"}, {"id": "b", "label": "Kondisjon er det maksimale oksygenopptaket, utholdenhet er å holde prestasjonen gjennom aktiviteten"}, {"id": "c", "label": "Utholdenhet er det maksimale oksygenopptaket, kondisjon er å holde prestasjonen gjennom aktiviteten"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000022', 't2-trening-av-egenskapene-2', '1', 'Hva er viktigst for barn?', '[{"id": "a", "label": "Utholdenhet. Vekten på kondisjon øker fra 15 til 16 år"}, {"id": "b", "label": "Maksimal kondisjon fra 9 år"}, {"id": "c", "label": "Maksimal styrke før puberteten"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000023', 't2-trening-av-egenskapene-3', '1', 'Hva stemmer om trening med høy intensitet?', '[{"id": "a", "label": "Den gir liten effekt for unge"}, {"id": "b", "label": "Den skal alltid kjøres til total utmattelse"}, {"id": "c", "label": "Den gir mye effekt på kort tid, men skal ikke kjøres til total utmattelse"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000024', 't2-trening-av-egenskapene-4', '1', 'Hva bør styrketrening for barn og unge legge vekt på?', '[{"id": "a", "label": "Tunge løft for maksimal styrke så tidlig som mulig"}, {"id": "b", "label": "Allsidig utvikling og teknikk, og lite maksimal styrke"}, {"id": "c", "label": "Ingenting, styrketrening bør vente til de er voksne"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000025', 't2-trening-av-egenskapene-5', '1', 'Hvordan legges hurtighetstrening opp?', '[{"id": "a", "label": "4 til 8 korte drag med høy innsats og gode pauser, høyst 1 til 2 ganger i uken"}, {"id": "b", "label": "Mange lange drag med korte pauser, hver dag"}, {"id": "c", "label": "Rolig tempo over lang tid"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000026', 't2-banestrategi-1', '1', 'Hvordan bør et slag på banen vurderes?', '[{"id": "a", "label": "Ut fra hvor ballen endte"}, {"id": "b", "label": "Ut fra det beste slaget spilleren kan slå"}, {"id": "c", "label": "Som ett utfall fra et mønster: vurder valget, ikke utfallet"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000027', 't2-banestrategi-2', '1', 'Hva er PEI?', '[{"id": "a", "label": "Gjennomsnittlig bom delt på lengden på slaget"}, {"id": "b", "label": "Andelen fairwaytreff i en runde"}, {"id": "c", "label": "Avstanden til flagget etter innspillet"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000028', 't2-banestrategi-3', '1', 'En spiller har PEI 7 %. Snittbommen er 7 meter på 100 meter. Hva er den på 200 meter?', '[{"id": "a", "label": "7 meter"}, {"id": "b", "label": "14 meter"}, {"id": "c", "label": "28 meter"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000029', 't2-banestrategi-4', '1', 'Hva gjør bias med slagmønsteret?', '[{"id": "a", "label": "Det gjør mønsteret større"}, {"id": "b", "label": "Det gjør mønsteret mindre"}, {"id": "c", "label": "Det flytter hele mønsteret uten å endre spredningen"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000030', 't2-banestrategi-5', '1', 'Mønsteret til spilleren er større enn greenen. Hva er ofte det beste siktet?', '[{"id": "a", "label": "Midten av greenen"}, {"id": "b", "label": "Flagget"}, {"id": "c", "label": "Den siden av greenen som har mest fare"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000031', 't2-sunn-idrett-1', '1', 'Du er bekymret for en spiller. Hva gjør du?', '[{"id": "a", "label": "Venter til du er helt sikker"}, {"id": "b", "label": "Tar tak tidlig og ber om en samtale, og prøver igjen hvis du blir avvist"}, {"id": "c", "label": "Spør lagkameratene om hva de har sett"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000032', 't2-sunn-idrett-2', '1', 'Hva er rollen din når en spiller strever med mat og kropp?', '[{"id": "a", "label": "Du er støtte, ikke behandler, og skal ikke sitte med bekymringen alene"}, {"id": "b", "label": "Du lager en kostplan og følger den opp"}, {"id": "c", "label": "Du holder det for deg selv så spilleren ikke mister tilliten"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000033', 't2-sunn-idrett-3', '1', 'Når er det særlig viktig å følge med?', '[{"id": "a", "label": "Bare i konkurransesesongen"}, {"id": "b", "label": "Bare hos spillere som satser mot toppen"}, {"id": "c", "label": "I puberteten og overgangen til senior, ved slanking og ved skade eller sykdom"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000034', 't2-sunn-idrett-4', '1', 'Hva er rådet om å kommentere kropp?', '[{"id": "a", "label": "Positive kommentarer er alltid bra"}, {"id": "b", "label": "Ikke kommenter din egen eller andres kropp, verken positivt eller negativt"}, {"id": "c", "label": "Kommenter bare kroppen til de som presterer godt"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000035', 't2-sunn-idrett-5', '1', 'Helsen til en ung spiller er i fare. Hva gjør du?', '[{"id": "a", "label": "Informerer foreldrene, og sier til spilleren hvem du kontakter og hva du vil si"}, {"id": "b", "label": "Lover spilleren at ingen får vite noe"}, {"id": "c", "label": "Kontakter foreldrene uten å si det til spilleren"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000036', 't2-idrettsernaering-1-1', '1', 'Hva er grunnmuren i idrettsernæring?', '[{"id": "a", "label": "Kosttilskudd tilpasset idretten"}, {"id": "b", "label": "Måltidet rett før konkurranse"}, {"id": "c", "label": "Hverdagskosten: nok mat, variert mat og god måltidsrytme"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000037', 't2-idrettsernaering-1-2', '1', 'Hva er de tre B-ene i hvert måltid?', '[{"id": "a", "label": "Bensin, beskyttelse og byggesteiner"}, {"id": "b", "label": "Brød, bær og bønner"}, {"id": "c", "label": "Balanse, begrensning og belønning"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000038', 't2-idrettsernaering-1-3', '1', 'Hva stemmer om protein for unge spillere?', '[{"id": "a", "label": "Unge som trener mye, trenger proteinpulver"}, {"id": "b", "label": "Vanlig mat gir nok, og overskuddet blir ikke til muskler"}, {"id": "c", "label": "Jo mer protein, desto mer muskler"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000039', 't2-idrettsernaering-1-4', '1', 'Hvilken måltidsrytme anbefales?', '[{"id": "a", "label": "Tre store måltider uten noe imellom"}, {"id": "b", "label": "Å spise bare når man er sulten"}, {"id": "c", "label": "Fire hovedmåltider og 1 til 3 mellommåltider, omtrent hver tredje til fjerde time"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000040', 't2-idrettsernaering-1-5', '1', 'En spiller har trening rett etter skolen. Hva er rådet?', '[{"id": "a", "label": "Et mellommåltid før økta"}, {"id": "b", "label": "Å vente med mat til etter treningen"}, {"id": "c", "label": "En energidrikk på vei til trening"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000041', 't2-idrettsernaering-2-1', '1', 'Hva bør spilleren spise før trening?', '[{"id": "a", "label": "Mest protein, rett før økta"}, {"id": "b", "label": "Mye karbohydrater, en til tre timer før"}, {"id": "c", "label": "Ingenting, trening på tom mage gir best effekt"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000042', 't2-idrettsernaering-2-2', '1', 'Hva bør spilleren spise etter trening?', '[{"id": "a", "label": "Karbohydrater og proteiner, og raskt når neste økt er snart"}, {"id": "b", "label": "Bare vann de første timene"}, {"id": "c", "label": "Ingenting før neste hovedmåltid"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000043', 't2-idrettsernaering-2-3', '1', 'Hva stemmer om kreatin for ungdom?', '[{"id": "a", "label": "Det anbefales fra 13 år"}, {"id": "b", "label": "Det er nødvendig for styrkeframgang"}, {"id": "c", "label": "Det har ingen bevist effekt hos ungdom og anbefales ikke"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000044', 't2-idrettsernaering-2-4', '1', 'Hva stemmer om energidrikk?', '[{"id": "a", "label": "Det er det samme som sportsdrikk"}, {"id": "b", "label": "Det er ikke anbefalt for unge, og er ikke det samme som sportsdrikk"}, {"id": "c", "label": "Det passer godt før en turneringsrunde"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000045', 't2-idrettsernaering-2-5', '1', 'Hva er tegn på at en spiller får i seg nok energi?', '[{"id": "a", "label": "Godt humør, god søvn og konsentrasjon, overskudd, frisk og skadefri"}, {"id": "b", "label": "Jevn vektnedgang gjennom sesongen"}, {"id": "c", "label": "At spilleren alltid er sliten etter trening"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000046', 't2-ren-utover-1', '1', 'Hvem gjelder dopingreglene for?', '[{"id": "a", "label": "Bare utøvere på toppnivå"}, {"id": "b", "label": "Bare utøvere over 18 år"}, {"id": "c", "label": "Alle medlemmer av NIF og alle på organisert trening og konkurranser i NIFs regi, uansett nivå"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000047', 't2-ren-utover-2', '1', 'Hva kan være et brudd på dopingreglene?', '[{"id": "a", "label": "Bare en positiv prøve"}, {"id": "b", "label": "Også bruk, å unndra seg kontroll, å manipulere en prøve, å omsette eller besitte, og å true en varsler"}, {"id": "c", "label": "Bare det som skjer i konkurranse"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000048', 't2-ren-utover-3', '1', 'Hva betyr fargene i legemiddelsøket?', '[{"id": "a", "label": "Grønt er tillatt, gult betyr sjekk nærmere, rødt er forbudt"}, {"id": "b", "label": "Grønt er reseptfritt, gult er reseptbelagt, rødt er narkotika"}, {"id": "c", "label": "Grønt er for barn, gult for ungdom, rødt for voksne"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000049', 't2-ren-utover-4', '1', 'Hva stemmer om kosttilskudd og doping?', '[{"id": "a", "label": "Tilskudd kjøpt i norsk butikk er uten risiko"}, {"id": "b", "label": "Treneren har ansvaret hvis spilleren ikke visste om stoffet"}, {"id": "c", "label": "All bruk gir en risiko, og spilleren har alltid ansvaret"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2d00000-0000-0000-0000-000000000050', 't2-ren-utover-5', '1', 'En spiller spør deg om hun bør bruke et kosttilskudd. Hva gjør du?', '[{"id": "a", "label": "Anbefaler det du bruker selv"}, {"id": "b", "label": "Henviser til lege eller ernæringsfysiolog"}, {"id": "c", "label": "Ber henne spørre selgeren i butikken"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a3d00000-0000-0000-0000-000000000001', 't3-fra-treff-1', '1', 'Med driver treffes ballen lavt på slagflaten. Hva skjer med ballen?', '[{"id": "a", "label": "Høyere launch angle og mindre spinn"}, {"id": "b", "label": "Lavere launch angle og mer spinn"}, {"id": "c", "label": "Ingenting, treffhøyden betyr bare noe med jern"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000002', 't3-fra-treff-2', '1', 'Ballen treffes på tåa med driver. Hva slags spinn gir gear effect?', '[{"id": "a", "label": "Draw-spinn"}, {"id": "b", "label": "Fade-spinn"}, {"id": "c", "label": "Ingen sidespinn, bare mer backspin"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000003', 't3-fra-treff-3', '1', 'Hva skjer med spin rate når spin loft øker forbi toppunktet på spin loft-fjellet?', '[{"id": "a", "label": "Den fortsetter å stige så lenge loftet øker"}, {"id": "b", "label": "Den står stille på toppunktet"}, {"id": "c", "label": "Den faller igjen, fordi ballen glir gjennom hele treffet uten å gripe"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000004', 't3-fra-treff-4', '1', 'Face to path er den samme med driver og 6-jern. Hvilken kølle kurver mest?', '[{"id": "a", "label": "Driveren, fordi lav spin loft gir mer tilt på spin axis"}, {"id": "b", "label": "6-jernet, fordi det har mer loft"}, {"id": "c", "label": "Begge kurver like mye, fordi face to path er lik"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000005', 't3-fra-treff-5', '1', 'Ballen skal stoppe på kort lengde. Hva bør landing angle være ifølge Trackman?', '[{"id": "a", "label": "Flatere enn 30°"}, {"id": "b", "label": "Brattere enn 45°"}, {"id": "c", "label": "Det spiller ingen rolle så lenge spin rate er høy"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000006', 't3-treffpunkt-1', '1', 'Hvordan er spredningen mellom hæl og tå sammenlignet med spredningen i høyden på slagflaten?', '[{"id": "a", "label": "Mindre på alle nivåer"}, {"id": "b", "label": "Større hos proffer, mindre hos amatører"}, {"id": "c", "label": "Større på alle nivåer"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000007', 't3-treffpunkt-2', '1', 'Når kan du kalle et treff utenfor senter en tendens hos en spiller?', '[{"id": "a", "label": "Når du kjenner spillerens egen spredning over mange slag, og treffet ligger langt utenfor den"}, {"id": "b", "label": "Når treffet ligger utenfor ballens bredde fra senter"}, {"id": "c", "label": "Når to treff på rad havner samme sted"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000008', 't3-treffpunkt-3', '1', 'Hva koster et tå- eller hæltreff først og fremst med jern?', '[{"id": "a", "label": "Retning, fordi gear effect er stor"}, {"id": "b", "label": "Lengde"}, {"id": "c", "label": "Spinn, fordi tyngdepunktet ligger langt bak flaten"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000009', 't3-treffpunkt-4', '1', 'Du bruker face tape for å se treffet. Hva må du huske?', '[{"id": "a", "label": "Merket havner 2 til 4 mm for høyt, fordi ballen ruller opp flaten"}, {"id": "b", "label": "Merket havner for lavt, fordi ballen glir ned flaten"}, {"id": "c", "label": "Merket er like nøyaktig som Trackman"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000010', 't3-treffpunkt-5', '1', 'Hvilken årsak til at treffet flytter seg, er målt med dose og respons?', '[{"id": "a", "label": "Stivheten i skaftet"}, {"id": "b", "label": "Hvor sterkt grepet er"}, {"id": "c", "label": "Tee-høyden"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000011', 't3-lie-1', '1', 'Spilleren står vinkelrett på bakken i en oppoverbakke. Hva skjer med attack angle, dynamic loft og spin loft, målt mot horisonten?', '[{"id": "a", "label": "Attack angle og dynamic loft peker høyere, og spin loft står stille"}, {"id": "b", "label": "Spin loft øker like mye som helningen"}, {"id": "c", "label": "Alle tre er uendret"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000012', 't3-lie-2', '1', 'Ballen ligger over føttene for en høyrehendt spiller, og sålen følger bakken. Hvor peker slagflaten?', '[{"id": "a", "label": "Til høyre"}, {"id": "b", "label": "Til venstre"}, {"id": "c", "label": "Rett på mål, fordi svingen er den samme"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000013', 't3-lie-3', '1', 'Hvorfor peker slagflaten mer til siden med wedge enn med 7-jern i samme sidehelning?', '[{"id": "a", "label": "Wedgen har kortere skaft"}, {"id": "b", "label": "Wedgen svinges brattere"}, {"id": "c", "label": "Wedgen har mer loft i treffet"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000014', 't3-lie-4', '1', 'Du måler med Trackman i en skråning. Hva må du huske?', '[{"id": "a", "label": "Trackman måler mot horisonten, så helningen ligger inne i launch angle, attack angle og dynamic loft"}, {"id": "b", "label": "Trackman måler mot bakken, så helningen er trukket fra"}, {"id": "c", "label": "Trackman kan ikke brukes i skråning"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000015', 't3-lie-5', '1', 'Det kommer gress mellom slagflaten og ballen med wedge. Hva skjer?', '[{"id": "a", "label": "Ballen starter lavere og får mer spinn"}, {"id": "b", "label": "Ballen starter høyere og får mindre spinn"}, {"id": "c", "label": "Ingenting, gresset påvirker bare lengden"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000016', 't3-leddene-1', '1', 'Hva endrer fleksjon og ekstensjon i venstre håndledd mest i treffet?', '[{"id": "a", "label": "Face angle"}, {"id": "b", "label": "Dynamic loft"}, {"id": "c", "label": "Club path"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000017', 't3-leddene-2', '1', 'Hva endrer pronasjon og supinasjon i underarmen mest?', '[{"id": "a", "label": "Face angle"}, {"id": "b", "label": "Dynamic loft"}, {"id": "c", "label": "Begge like mye"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000018', 't3-leddene-3', '1', 'Hva er en korridor?', '[{"id": "a", "label": "Den posisjonen spilleren må være i for å treffe godt"}, {"id": "b", "label": "Svingbanen køllehodet følger i nedsvingen"}, {"id": "c", "label": "Området proffene ligger innenfor for én vinkel, ikke en fasit for spilleren din"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000019', 't3-leddene-4', '1', 'Venstre håndledd er utenfor korridoren i treffet. Hva sier det?', '[{"id": "a", "label": "At bladet er åpent"}, {"id": "b", "label": "Lite alene: andre ledd kan ha gjort opp for det, så posisjonene må leses sammen"}, {"id": "c", "label": "At spilleren må endre håndleddet først"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000020', 't3-leddene-5', '1', 'Underarmen er i ytterposisjon, og bladet er fortsatt åpent. Hva skjer?', '[{"id": "a", "label": "Et annet ledd, som skulderen eller håndleddet, tar over og leverer bladet"}, {"id": "b", "label": "Bladet forblir åpent, for ingen andre ledd kan lukke det"}, {"id": "c", "label": "Spilleren slipper kølla med høyre hånd"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000021', 't3-grepet-1', '1', 'Hva bærer styrken i grepet?', '[{"id": "a", "label": "Bare hvor hendene ligger på grepet"}, {"id": "b", "label": "Bare antall knoker spilleren ser"}, {"id": "c", "label": "Tre ledd per hånd: håndleddet, underarmen og skulderen"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000022', 't3-grepet-2', '1', 'Hva gjør ekstensjon i venstre håndledd med bladet i oppstillingen?', '[{"id": "a", "label": "Lukker face angle, men legger på loft"}, {"id": "b", "label": "Åpner face angle og tar loft av"}, {"id": "c", "label": "Endrer ingenting før armen beveger seg"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000023', 't3-grepet-3', '1', 'Hva skjer med det samme ekstenderte venstre håndleddet fra P1 til P2?', '[{"id": "a", "label": "Bladet dreies lukket om skaftet"}, {"id": "b", "label": "Bladet dreies åpent om skaftet, mer jo lenger armen kommer"}, {"id": "c", "label": "Bladet står som i oppstillingen"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000024', 't3-grepet-4', '1', 'Hva i høyre arm lukker bladet?', '[{"id": "a", "label": "Pronasjon i underarmen og innrotasjon i skulderen"}, {"id": "b", "label": "Supinasjon i underarmen og utrotasjon i skulderen"}, {"id": "c", "label": "Fleksjon i håndleddet"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000025', 't3-grepet-5', '1', 'To spillere har samme face angle i oppstillingen. Hva kan du si om grepet?', '[{"id": "a", "label": "De har samme grep"}, {"id": "b", "label": "De har samme knoker og V-er"}, {"id": "c", "label": "Styrken kan sitte i ulike ledd, og armen og loftet kan være ulike"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000026', 't3-statistikk-1', '1', 'Spiller A har club path fra −6° til +6°, og snittet er 0°. Hva sier det?', '[{"id": "a", "label": "Snittet skjuler spredningen: ikke ett slag lå på 0°"}, {"id": "b", "label": "Spilleren treffer målet"}, {"id": "c", "label": "Måleren har en fast feil"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000027', 't3-statistikk-2', '1', 'Ett vilt slag kommer med i målingen. Hvilket mål flytter seg nesten ikke?', '[{"id": "a", "label": "Snittet"}, {"id": "b", "label": "Standardavviket"}, {"id": "c", "label": "Medianen"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000028', 't3-statistikk-3', '1', 'Du vil vite snittet dobbelt så nøyaktig. Hvor mange slag trenger du?', '[{"id": "a", "label": "Dobbelt så mange"}, {"id": "b", "label": "Fire ganger så mange"}, {"id": "c", "label": "Ti ganger så mange"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000029', 't3-statistikk-4', '1', 'Hva er størst etter én turneringsrunde: flaks eller forskjellene i ferdighet?', '[{"id": "a", "label": "Flaksen"}, {"id": "b", "label": "Ferdigheten"}, {"id": "c", "label": "De er like store etter én runde"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000030', 't3-statistikk-5', '1', 'Hva er et awful shot?', '[{"id": "a", "label": "Et slag som havner utenfor fairway"}, {"id": "b", "label": "Et slag som koster mer enn 0,8 slag mot det som er forventet fra samme leie og avstand"}, {"id": "c", "label": "Et slag med club path over 6°"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000031', 't3-belastning-1', '1', 'Hvor stor del av skadene i golf er overbelastningsskader?', '[{"id": "a", "label": "Om lag fire av fem"}, {"id": "b", "label": "Om lag én av fem"}, {"id": "c", "label": "Om lag halvparten"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000032', 't3-belastning-2', '1', 'Hvilket område er oftest skadet i nesten alle grupper av golfspillere?', '[{"id": "a", "label": "Kneet"}, {"id": "b", "label": "Korsryggen"}, {"id": "c", "label": "Albuen"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000033', 't3-belastning-3', '1', 'Hva er det farligste med belastning?', '[{"id": "a", "label": "At nivået er høyt"}, {"id": "b", "label": "At spilleren slår mange driverslag"}, {"id": "c", "label": "Hoppet: en uke med mye mer enn spilleren er vant til"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000034', 't3-belastning-4', '1', 'Hvilken regel gjelder for organisert trening hos juniorer?', '[{"id": "a", "label": "Ikke flere timer i uka enn alderen i år, alle idretter til sammen"}, {"id": "b", "label": "Maks ti timer i uka uansett alder"}, {"id": "c", "label": "Ikke mer enn 500 baller i uka"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3d00000-0000-0000-0000-000000000035', 't3-belastning-5', '1', 'Trafikklyset er rødt. Hva gjør du?', '[{"id": "a", "label": "Gir spilleren full hvile til smerten er borte"}, {"id": "b", "label": "Kutter fulle slag og beholder kort spill og putt, og sender spilleren videre hvis det varer"}, {"id": "c", "label": "Fortsetter planen og følger med"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00')
) as v (id, question_key, version_number, prompt, options, correct_option_id, points, created_by, created_at, published_at)
on conflict do nothing;

-- quiz_definitions: 22 rader
insert into public.quiz_definitions (id, activity_id, revision_number, title, pass_percent, max_attempts, retry_delay_hours, is_published, created_by, created_at, published_at)
select
  v.id::uuid,
  v.activity_id::uuid,
  v.revision_number::integer,
  v.title::text,
  v.pass_percent::smallint,
  v.max_attempts::integer,
  v.retry_delay_hours::integer,
  v.is_published::boolean,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.published_at::timestamp with time zone
from (values
  ('a1e00000-0000-0000-0000-000000000001', 'a1c30000-0000-0000-0000-000000000001', '1', 'Kontrollspørsmål: Trenerrollen', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1c30000-0000-0000-0000-000000000002', '1', 'Kontrollspørsmål: Aldersrelatert trening 1', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1c30000-0000-0000-0000-000000000003', '1', 'Kontrollspørsmål: Ballfluktslovene', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1c30000-0000-0000-0000-000000000004', '1', 'Kontrollspørsmål: Impact', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.498734+00', '2026-12-27 10:45:21.498734+00'),
  ('a1e00000-0000-0000-0000-000000000005', 'a1c30000-0000-0000-0000-000000000005', '1', 'Kontrollspørsmål: Begreper', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.071958+00', '2026-12-27 10:45:22.071958+00'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2c30000-0000-0000-0000-000000000001', '1', 'Kontrollspørsmål: D-plane', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2c30000-0000-0000-0000-000000000002', '1', 'Kontrollspørsmål: Svinggeometri', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2c30000-0000-0000-0000-000000000003', '1', 'Kontrollspørsmål: Juniorgolf', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2c30000-0000-0000-0000-000000000004', '1', 'Kontrollspørsmål: Treningslære og kroppen', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2c30000-0000-0000-0000-000000000005', '1', 'Kontrollspørsmål: Trening av egenskapene', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2c30000-0000-0000-0000-000000000006', '1', 'Kontrollspørsmål: Banestrategi', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2c30000-0000-0000-0000-000000000007', '1', 'Kontrollspørsmål: Sunn idrett for trenere', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2c30000-0000-0000-0000-000000000008', '1', 'Kontrollspørsmål: Idrettsernæring 1', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2c30000-0000-0000-0000-000000000009', '1', 'Kontrollspørsmål: Idrettsernæring 2', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2c30000-0000-0000-0000-000000000010', '1', 'Kontrollspørsmål: Ren Utøver', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.846746+00', '2026-12-27 10:45:20.846746+00'),
  ('a3e00000-0000-0000-0000-000000000001', 'a3c30000-0000-0000-0000-000000000001', '1', 'Kontrollspørsmål: Fra treff til landing', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3e00000-0000-0000-0000-000000000002', 'a3c30000-0000-0000-0000-000000000002', '1', 'Kontrollspørsmål: Treffpunkt', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3e00000-0000-0000-0000-000000000003', 'a3c30000-0000-0000-0000-000000000003', '1', 'Kontrollspørsmål: Lie', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3e00000-0000-0000-0000-000000000004', 'a3c30000-0000-0000-0000-000000000004', '1', 'Kontrollspørsmål: Leddene og bladet', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3e00000-0000-0000-0000-000000000005', 'a3c30000-0000-0000-0000-000000000005', '1', 'Kontrollspørsmål: Grepet', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3e00000-0000-0000-0000-000000000006', 'a3c30000-0000-0000-0000-000000000006', '1', 'Kontrollspørsmål: Tallene lyver alene', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00'),
  ('a3e00000-0000-0000-0000-000000000007', 'a3c30000-0000-0000-0000-000000000007', '1', 'Kontrollspørsmål: Belastning og skader', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:22.197017+00', '2026-12-27 10:45:22.197017+00')
) as v (id, activity_id, revision_number, title, pass_percent, max_attempts, retry_delay_hours, is_published, created_by, created_at, published_at)
on conflict do nothing;

-- quiz_question_links: 110 rader
insert into public.quiz_question_links (quiz_definition_id, question_version_id, sort_order)
select
  v.quiz_definition_id::uuid,
  v.question_version_id::uuid,
  v.sort_order::smallint
from (values
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000001', '1'),
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000002', '2'),
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000003', '3'),
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000004', '4'),
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000005', '5'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000006', '1'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000007', '2'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000008', '3'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000009', '4'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000010', '5'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000011', '1'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000012', '2'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000013', '3'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000014', '4'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000015', '5'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000016', '1'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000017', '2'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000018', '3'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000019', '4'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000020', '5'),
  ('a1e00000-0000-0000-0000-000000000005', 'a1d00000-0000-0000-0000-000000000021', '1'),
  ('a1e00000-0000-0000-0000-000000000005', 'a1d00000-0000-0000-0000-000000000022', '2'),
  ('a1e00000-0000-0000-0000-000000000005', 'a1d00000-0000-0000-0000-000000000023', '3'),
  ('a1e00000-0000-0000-0000-000000000005', 'a1d00000-0000-0000-0000-000000000024', '4'),
  ('a1e00000-0000-0000-0000-000000000005', 'a1d00000-0000-0000-0000-000000000025', '5'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000001', '1'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000002', '2'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000003', '3'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000004', '4'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000005', '5'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000006', '1'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000007', '2'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000008', '3'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000009', '4'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000010', '5'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000011', '1'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000012', '2'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000013', '3'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000014', '4'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000015', '5'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000016', '1'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000017', '2'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000018', '3'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000019', '4'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000020', '5'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000021', '1'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000022', '2'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000023', '3'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000024', '4'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000025', '5'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000026', '1'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000027', '2'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000028', '3'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000029', '4'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000030', '5'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000031', '1'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000032', '2'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000033', '3'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000034', '4'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000035', '5'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000036', '1'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000037', '2'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000038', '3'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000039', '4'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000040', '5'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000041', '1'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000042', '2'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000043', '3'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000044', '4'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000045', '5'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000046', '1'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000047', '2'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000048', '3'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000049', '4'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000050', '5'),
  ('a3e00000-0000-0000-0000-000000000001', 'a3d00000-0000-0000-0000-000000000001', '1'),
  ('a3e00000-0000-0000-0000-000000000001', 'a3d00000-0000-0000-0000-000000000002', '2'),
  ('a3e00000-0000-0000-0000-000000000001', 'a3d00000-0000-0000-0000-000000000003', '3'),
  ('a3e00000-0000-0000-0000-000000000001', 'a3d00000-0000-0000-0000-000000000004', '4'),
  ('a3e00000-0000-0000-0000-000000000001', 'a3d00000-0000-0000-0000-000000000005', '5'),
  ('a3e00000-0000-0000-0000-000000000002', 'a3d00000-0000-0000-0000-000000000006', '1'),
  ('a3e00000-0000-0000-0000-000000000002', 'a3d00000-0000-0000-0000-000000000007', '2'),
  ('a3e00000-0000-0000-0000-000000000002', 'a3d00000-0000-0000-0000-000000000008', '3'),
  ('a3e00000-0000-0000-0000-000000000002', 'a3d00000-0000-0000-0000-000000000009', '4'),
  ('a3e00000-0000-0000-0000-000000000002', 'a3d00000-0000-0000-0000-000000000010', '5'),
  ('a3e00000-0000-0000-0000-000000000003', 'a3d00000-0000-0000-0000-000000000011', '1'),
  ('a3e00000-0000-0000-0000-000000000003', 'a3d00000-0000-0000-0000-000000000012', '2'),
  ('a3e00000-0000-0000-0000-000000000003', 'a3d00000-0000-0000-0000-000000000013', '3'),
  ('a3e00000-0000-0000-0000-000000000003', 'a3d00000-0000-0000-0000-000000000014', '4'),
  ('a3e00000-0000-0000-0000-000000000003', 'a3d00000-0000-0000-0000-000000000015', '5'),
  ('a3e00000-0000-0000-0000-000000000004', 'a3d00000-0000-0000-0000-000000000016', '1'),
  ('a3e00000-0000-0000-0000-000000000004', 'a3d00000-0000-0000-0000-000000000017', '2'),
  ('a3e00000-0000-0000-0000-000000000004', 'a3d00000-0000-0000-0000-000000000018', '3'),
  ('a3e00000-0000-0000-0000-000000000004', 'a3d00000-0000-0000-0000-000000000019', '4'),
  ('a3e00000-0000-0000-0000-000000000004', 'a3d00000-0000-0000-0000-000000000020', '5'),
  ('a3e00000-0000-0000-0000-000000000005', 'a3d00000-0000-0000-0000-000000000021', '1'),
  ('a3e00000-0000-0000-0000-000000000005', 'a3d00000-0000-0000-0000-000000000022', '2'),
  ('a3e00000-0000-0000-0000-000000000005', 'a3d00000-0000-0000-0000-000000000023', '3'),
  ('a3e00000-0000-0000-0000-000000000005', 'a3d00000-0000-0000-0000-000000000024', '4'),
  ('a3e00000-0000-0000-0000-000000000005', 'a3d00000-0000-0000-0000-000000000025', '5'),
  ('a3e00000-0000-0000-0000-000000000006', 'a3d00000-0000-0000-0000-000000000026', '1'),
  ('a3e00000-0000-0000-0000-000000000006', 'a3d00000-0000-0000-0000-000000000027', '2'),
  ('a3e00000-0000-0000-0000-000000000006', 'a3d00000-0000-0000-0000-000000000028', '3'),
  ('a3e00000-0000-0000-0000-000000000006', 'a3d00000-0000-0000-0000-000000000029', '4'),
  ('a3e00000-0000-0000-0000-000000000006', 'a3d00000-0000-0000-0000-000000000030', '5'),
  ('a3e00000-0000-0000-0000-000000000007', 'a3d00000-0000-0000-0000-000000000031', '1'),
  ('a3e00000-0000-0000-0000-000000000007', 'a3d00000-0000-0000-0000-000000000032', '2'),
  ('a3e00000-0000-0000-0000-000000000007', 'a3d00000-0000-0000-0000-000000000033', '3'),
  ('a3e00000-0000-0000-0000-000000000007', 'a3d00000-0000-0000-0000-000000000034', '4'),
  ('a3e00000-0000-0000-0000-000000000007', 'a3d00000-0000-0000-0000-000000000035', '5')
) as v (quiz_definition_id, question_version_id, sort_order)
on conflict do nothing;

-- assignment_definitions: 5 rader
insert into public.assignment_definitions (activity_id, assessment_scale, default_deadline, instructions, created_by, created_at, second_deadline, third_deadline)
select
  v.activity_id::uuid,
  v.assessment_scale::assignment_assessment_scale,
  v.default_deadline::timestamp with time zone,
  v.instructions::text,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.second_deadline::timestamp with time zone,
  v.third_deadline::timestamp with time zone
from (values
  ('a2c40000-0000-0000-0000-000000000002', 'pass_fail', '2026-09-30 21:59:00+00', 'Last opp en video der du presenterer D-plane og svinggeometri. Eksamenen vurderes til godkjent eller ikke godkjent.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:20.969613+00', '2026-11-30 22:59:00+00', '2027-01-30 22:59:00+00'),
  ('a2c40000-0000-0000-0000-000000000003', 'pass_fail', '2026-10-15 21:59:00+00', 'Last opp periodeplanen med minst to langsiktige mål over to måneder, laget sammen med utøveren: ett mål for golfferdigheter og ett for livsferdigheter. Eksamenen vurderes til godkjent eller ikke godkjent.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.61308+00', '2026-12-15 22:59:00+00', '2027-02-15 22:59:00+00'),
  ('a3c40000-0000-0000-0000-000000000001', 'pass_fail', '2027-10-15 21:59:00+00', 'DAT gjennomføres på samling. Kurslæreren registrerer om testen er bestått. Du leverer ingenting her.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.61308+00', '2027-12-15 22:59:00+00', '2028-02-15 22:59:00+00'),
  ('a3c40000-0000-0000-0000-000000000002', 'pass_fail', '2027-03-01 22:59:00+00', 'Last opp årsplanen du har laget sammen med utøveren etter NGFs årsplanmal.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.61308+00', '2027-05-01 21:59:00+00', '2027-07-01 21:59:00+00'),
  ('a3c40000-0000-0000-0000-000000000003', 'pass_fail', '2027-11-15 22:59:00+00', 'Last opp referat fra evalueringsmøtet med utøveren, bygd på årsplanen dere har jobbet etter.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.61308+00', '2028-01-15 22:59:00+00', '2028-03-15 22:59:00+00')
) as v (activity_id, assessment_scale, default_deadline, instructions, created_by, created_at, second_deadline, third_deadline)
on conflict do nothing;

-- practice_definitions: 3 rader
insert into public.practice_definitions (activity_id, required_minutes, max_planning_minutes, approval_mode, auto_delay_hours, created_by, created_at, updated_at, electives_required, deadline_on, next_review_on, target_groups, third_deadline_on)
select
  v.activity_id::uuid,
  v.required_minutes::integer,
  v.max_planning_minutes::integer,
  v.approval_mode::practice_approval_mode,
  v.auto_delay_hours::integer,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.updated_at::timestamp with time zone,
  v.electives_required::smallint,
  v.deadline_on::date,
  v.next_review_on::date,
  v.target_groups::text[],
  v.third_deadline_on::date
from (values
  ('a1c50000-0000-0000-0000-000000000005', '2700', '2700', 'manual_review', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.173435+00', '2026-12-27 10:45:21.173435+00', '2', '2026-11-01', '2027-02-01', '{"Barn (6–12 år)","Juniorer (13–19 år)","Voksne nybegynnere","Viderekomne voksne",Paragolf,"Blandet gruppe"}', '2027-05-01'),
  ('a2c50000-0000-0000-0000-000000000001', '4500', '4500', 'manual_review', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-27 10:45:21.173435+00', '2026-12-27 10:45:21.173435+00', '2', '2026-11-01', '2027-02-01', '{"Egen juniorgruppe","Egen treningsgruppe voksne","Barn (6–12 år)",Jentegruppe,Paragolf,"Blandet gruppe"}', '2027-05-01'),
  ('a3200000-0000-0000-0000-000000000005', '5400', '5400', 'manual_review', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:30:00+00', '2026-12-27 10:45:21.61308+00', '3', '2027-11-01', '2028-02-01', '{Prestasjonsgruppe,Juniorelite,Enkeltspiller,"Voksne på ulike nivåer",Trenerteam,Paragolf}', '2028-05-01')
) as v (activity_id, required_minutes, max_planning_minutes, approval_mode, auto_delay_hours, created_by, created_at, updated_at, electives_required, deadline_on, next_review_on, target_groups, third_deadline_on)
on conflict do nothing;

-- practice_requirements: 26 rader
insert into public.practice_requirements (id, activity_id, kind, title, description, min_minutes, max_planning_percent, sort_order)
select
  v.id::uuid,
  v.activity_id::uuid,
  v.kind::practice_requirement_kind,
  v.title::text,
  v.description::text,
  v.min_minutes::integer,
  v.max_planning_percent::smallint,
  v.sort_order::integer
from (values
  ('a1f50000-0000-0000-0000-000000000001', 'a1c50000-0000-0000-0000-000000000005', 'mandatory', 'Praksis', 'Minimum 25 timer trening med barn og/eller nybegynnere i en norsk golfklubb. Inntil 20 % kan være planlegging og evaluering. Øktene skal utfordre både på golf og person.', '1500', '20', '1'),
  ('a1f50000-0000-0000-0000-000000000002', 'a1c50000-0000-0000-0000-000000000005', 'mandatory', 'Observert økt', 'Lede én økt observert av trener, veileder eller kontaktperson, med tilbakemelding etter NGFs vurderingsskjema. Lag observasjonsskjema.', null, '20', '2'),
  ('a1f50000-0000-0000-0000-000000000003', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Observere hovedtrener', 'Observere to økter ledet av klubbens PGA-trener.', null, '20', '3'),
  ('a1f50000-0000-0000-0000-000000000004', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Nybegynneropplæring', 'Assistere på et VTG-kurs eller nybegynnerkurs, og selv lede minst én økt i kurset.', null, '20', '4'),
  ('a1f50000-0000-0000-0000-000000000005', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Stjernejakt', 'Planlegge, lede og evaluere 2 dager med stjernejakt for barn.', null, '20', '5'),
  ('a1f50000-0000-0000-0000-000000000006', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Tilpasset økt', 'Tilpasse og lede en økt for en gruppe med særskilte behov: paragolf, voksne nybegynnere eller svært ulikt nivå.', null, '20', '6'),
  ('a1f50000-0000-0000-0000-000000000007', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Klubbaktivitet', 'Bidra på en banecamp, familiedag eller medlemsaktivitet, og beskrive trenerens rolle i klubben.', null, '20', '7'),
  ('a2f50000-0000-0000-0000-000000000001', 'a2c50000-0000-0000-0000-000000000001', 'mandatory', 'Praksis', 'Minimum 40 timer trening med egen junior- eller treningsgruppe i en norsk golfklubb gjennom sesongen. Inntil 20 % kan være planlegging og evaluering. Øktene skal følge periodeplanen og utfordre spillerne teknisk, taktisk, fysisk og mentalt.', '2400', '20', '1'),
  ('a2f50000-0000-0000-0000-000000000002', 'a2c50000-0000-0000-0000-000000000001', 'mandatory', 'Periodeplan', 'Lage en periodeplan for egen gruppe eller utøver, forankret i klubbens sportslige plan.', null, '20', '2'),
  ('a2f50000-0000-0000-0000-000000000003', 'a2c50000-0000-0000-0000-000000000001', 'mandatory', 'Observert økt', 'Lede to økter med differensiering for ulike nivåer, observert av veileder eller kontaktperson, med tilbakemelding etter NGFs vurderingsskjema og egen selvvurdering.', null, '20', '3'),
  ('a2f50000-0000-0000-0000-000000000004', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Turnering', 'Planlegge, gjennomføre og evaluere en turnering.', null, '20', '4'),
  ('a2f50000-0000-0000-0000-000000000005', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Observere hovedtrener', 'Observere tre økter ledet av klubbens PGA-trener.', null, '20', '5'),
  ('a2f50000-0000-0000-0000-000000000006', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Fysisk trening', 'Lede to golfspesifikke fysiske økter (oppvarming, styrke, mobilitet) med skadeforebyggende fokus.', null, '20', '6'),
  ('a2f50000-0000-0000-0000-000000000007', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Tilpasset trening', 'Planlegge og lede en økt for en gruppe med svært ulikt nivå eller spillere med nedsatt funksjonsevne (paragolf).', null, '20', '7'),
  ('a2f50000-0000-0000-0000-000000000008', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Jenter i golf', 'Planlegge og gjennomføre et tiltak som gjør at jenter trives og blir i golfen, for eksempel en jentegruppe eller jentesamling.', null, '20', '8'),
  ('a2f50000-0000-0000-0000-000000000009', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Klubbarbeid', 'Delta i juniorkomité eller holde et foreldremøte om gruppas plan og klubbens støtteordninger.', null, '20', '9'),
  ('a3f50000-0000-0000-0000-000000000001', 'a3200000-0000-0000-0000-000000000005', 'mandatory', 'Praksis', 'Minimum 45 timer trening med spillere eller grupper i en norsk golfklubb over to sesonger. Inntil 20 % kan være planlegging, analyse og evaluering. Praksisen skal også omfatte leksjoner for spillere på ulike nivåer.', '2700', '20', '1'),
  ('a3f50000-0000-0000-0000-000000000002', 'a3200000-0000-0000-0000-000000000005', 'mandatory', 'Kapasitetsanalyse', 'Teste og analysere minst én spiller (statistikk, launch monitor, fysiske tester) og lage en kapasitetsanalyse med tiltak.', null, '20', '2'),
  ('a3f50000-0000-0000-0000-000000000003', 'a3200000-0000-0000-0000-000000000005', 'mandatory', 'Årsplan', 'Lage, følge opp og evaluere en periodisert årsplan, teknisk plan og turneringsplan for en spiller eller gruppe.', null, '20', '3'),
  ('a3f50000-0000-0000-0000-000000000004', 'a3200000-0000-0000-0000-000000000005', 'mandatory', 'Leksjonspraksis', 'Gi ti individuelle leksjoner til spillere på ulike nivåer, med leksjonsplan og oppfølging. To av leksjonene observeres av veileder eller hovedtrener.', null, '20', '4'),
  ('a3f50000-0000-0000-0000-000000000005', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Coaching i konkurranse', 'Følge spillere i to turneringer: forberedelse, coaching under og utviklingssamtale etter.', null, '20', '5'),
  ('a3f50000-0000-0000-0000-000000000006', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Observasjon av trener', 'Observere fire leksjoner eller gruppetreninger med en PGA-trener.', null, '20', '6'),
  ('a3f50000-0000-0000-0000-000000000007', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Veilede en trener', 'Observere og veilede en Trener 1- eller Trener 2-deltaker i praksisen, og gi tilbakemelding etter NGFs vurderingsskjema.', null, '20', '7'),
  ('a3f50000-0000-0000-0000-000000000008', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Videreutdanning', 'Videreutdanning i regi av PGA of Norway og NGF, for eksempel trenerkonferansen.', null, '20', '8'),
  ('a3f50000-0000-0000-0000-000000000009', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Future camp / RUM', 'Bidra på en Future camp- eller RUM-samling: forberedelse, gjennomføring og evaluering.', null, '20', '9'),
  ('a3f50000-0000-0000-0000-000000000010', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Treningsleir', 'Arrangere en treningsleir over minst tre dager: forberedelse, gjennomføring og evaluering.', null, '20', '10')
) as v (id, activity_id, kind, title, description, min_minutes, max_planning_percent, sort_order)
on conflict do nothing;

-- course_content_bindings: 0 rader

-- course_resource_bindings: 0 rader

-- pace_plans: 1 rader
insert into public.pace_plans (id, course_run_id, green_lag, red_lag, version, created_by, created_at)
select
  v.id::uuid,
  v.course_run_id::uuid,
  v.green_lag::integer,
  v.red_lag::integer,
  v.version::integer,
  v.created_by::uuid,
  v.created_at::timestamp with time zone
from (values
  ('a7000000-0000-0000-0000-000000000001', 'b1030000-0000-0000-0000-000000000001', '5', '15', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-21 07:00:00+00')
) as v (id, course_run_id, green_lag, red_lag, version, created_by, created_at)
on conflict do nothing;

-- pace_milestones: 4 rader
insert into public.pace_milestones (id, plan_id, at, percent)
select
  v.id::uuid,
  v.plan_id::uuid,
  v.at::timestamp with time zone,
  v.percent::integer
from (values
  ('a7100000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', '2026-03-14 23:00:00+00', '15'),
  ('a7100000-0000-0000-0000-000000000002', 'a7000000-0000-0000-0000-000000000001', '2026-05-31 22:00:00+00', '40'),
  ('a7100000-0000-0000-0000-000000000003', 'a7000000-0000-0000-0000-000000000001', '2026-09-30 22:00:00+00', '65'),
  ('a7100000-0000-0000-0000-000000000004', 'a7000000-0000-0000-0000-000000000001', '2027-02-28 23:00:00+00', '100')
) as v (id, plan_id, at, percent)
on conflict do nothing;

-- session_program_items: 13 rader
insert into public.session_program_items (id, course_session_id, day, start_time, end_time, title, note, link_url, resource_item_id, created_at, updated_at)
select
  v.id::uuid,
  v.course_session_id::uuid,
  v.day::date,
  v.start_time::time without time zone,
  v.end_time::time without time zone,
  v.title::text,
  v.note::text,
  v.link_url::text,
  v.resource_item_id::uuid,
  v.created_at::timestamp with time zone,
  v.updated_at::timestamp with time zone
from (values
  ('d7b00000-0000-0000-0001-000000000001', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '09:00:00', '09:30:00', 'Velkommen og presentasjon av kurset', null, null, null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0001-000000000002', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '09:30:00', '11:30:00', 'Trenerrollen', 'Teori i klubbhuset', 'https://trenerloypa.vercel.app/trener-1/pensum/trenerrollen/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0001-000000000003', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '11:30:00', '12:15:00', 'Lunsj', null, null, null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0001-000000000004', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '12:15:00', '15:00:00', 'Ballfluktslovene i praksis', 'På rangen', 'https://trenerloypa.vercel.app/trener-1/pensum/ballfluktslovene/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0001-000000000005', 'f1010000-0000-0000-0005-000000000001', '2026-04-25', '09:00:00', '12:00:00', 'Impact og treffpunkt', null, 'https://trenerloypa.vercel.app/trener-1/pensum/impact/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0001-000000000006', 'f1010000-0000-0000-0005-000000000001', '2026-04-25', '13:00:00', '16:00:00', 'Aldersrelatert trening', 'Praktisk økt med juniorer fra klubben', 'https://trenerloypa.vercel.app/trener-1/pensum/aldersrelatert-1/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0001-000000000007', 'f1010000-0000-0000-0005-000000000001', '2026-04-26', '09:00:00', '12:00:00', 'Planlegge en treningsøkt', null, null, null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0001-000000000008', 'f1010000-0000-0000-0005-000000000001', '2026-04-26', '12:00:00', '13:00:00', 'Oppsummering og veien videre', 'Praksis i klubb og arbeidskrav', null, null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0002-000000000001', 'f1020000-0000-0000-0000-000000000002', '2026-05-01', '09:00:00', '12:00:00', 'D-plane', 'Teori og videoanalyse', 'https://trenerloypa.vercel.app/trener-2/pensum/d-plane/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0002-000000000002', 'f1020000-0000-0000-0000-000000000002', '2026-05-01', '13:00:00', '16:00:00', 'Svinggeometri på rangen', null, 'https://trenerloypa.vercel.app/trener-2/pensum/svinggeometri/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0002-000000000003', 'f1020000-0000-0000-0000-000000000002', '2026-05-02', '09:00:00', '12:00:00', 'Trening av egenskapene', null, 'https://trenerloypa.vercel.app/trener-2/pensum/trening-av-egenskapene/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0002-000000000004', 'f1020000-0000-0000-0000-000000000002', '2026-05-02', '13:00:00', '16:00:00', 'Banestrategi', 'Ni hull med spillerne', 'https://trenerloypa.vercel.app/trener-2/pensum/banestrategi/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00'),
  ('d7b00000-0000-0000-0002-000000000005', 'f1020000-0000-0000-0000-000000000002', '2026-05-03', '09:00:00', '14:00:00', 'Juniorgolf og oppsummering', null, 'https://trenerloypa.vercel.app/trener-2/pensum/juniorgolf/', null, '2026-12-27 10:45:21.751523+00', '2026-12-27 10:45:21.751523+00')
) as v (id, course_session_id, day, start_time, end_time, title, note, link_url, resource_item_id, created_at, updated_at)
on conflict do nothing;

-- Publiser læringsløpene. Strukturen over kunne bare settes inn i kladd;
-- public.publish_learning_path() krever en innlogget administrator og kan
-- derfor ikke brukes her. Det finnes ingen påmeldte, så det er ingen
-- progresjonsrader å opprette.
update public.learning_paths
set status = 'published', published_by = 'c0000000-0000-0000-0000-00000000aaaa', published_at = '2026-12-27 10:45:21.173435+00'
where id = 'a1a00000-0000-0000-0000-000000000005' and status = 'draft';
update public.learning_paths
set status = 'published', published_by = 'c0000000-0000-0000-0000-00000000aaaa', published_at = '2026-12-27 10:45:20.846746+00'
where id = 'a2a00000-0000-0000-0000-000000000002' and status = 'draft';
update public.learning_paths
set status = 'published', published_by = 'c0000000-0000-0000-0000-00000000aaaa', published_at = '2026-12-27 10:45:09.109087+00'
where id = 'a3000000-0000-0000-0000-000000000001' and status = 'draft';

commit;
