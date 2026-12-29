-- Trener 1 · Fana GK: pensum fra Trenerløypa i læringsløpet, med kontrollspørsmål.
-- Bestilt av Sivert 2026-12-18: Ballfluktslovene, Impact, Trenerrollen og
-- Aldersrelatert trening 1 «som pensum» på Trener 1, på samme måte som Trener 2
-- (20261215_trener2_pensum.sql): hvert tema er en lenke til pensumsiden og fem
-- kontrollspørsmål. Temaet er fullført når spørsmålene er bestått (80 %,
-- ubegrenset antall forsøk, ingen ventetid).
-- Kilde for titler, beskrivelser og læringsmål:
-- https://trenerloypa.vercel.app/pensum/trenerloypa.json (nivå trener-1, samling «pensum»).
-- Spørsmålene er UTKAST skrevet ut fra pensumsidene 2026-12-18 og er ikke
-- faglig godkjent. Inndelingen i temaer og samlinger er også et forslag:
--   Treneren og spilleren (Trenerrollen, Aldersrelatert trening 1)  før samling 1
--   Golfteknikk (Ballfluktslovene)                                  før samling 1
--   Impact                                                          før samling 2
--   Praksis i klubb                                                 når som helst
--
-- KUN FOR DEMODATABASEN. Trener 1-løpet er publisert og låst. Som i
-- 20261216_trener2_arbeidskrav.sql settes det kort til kladd i samme
-- transaksjon, slik at deltakernes fullføringer beholdes. I ekte drift skal
-- dette gjøres som en ny utgave av løpet.
-- Krever 20261216_praksis_arbeidskrav.sql (Trener 1-løpet) og migrasjonene
-- 20261215090000_activity_external_pensum.sql og
-- 20261216090000_module_before_session.sql. Trygg å kjøre flere ganger.

do $$
declare
  run_id constant uuid := 'b1010000-0000-0000-0000-000000000005';
  path_id constant uuid := 'a1a00000-0000-0000-0000-000000000005';
  praksis_module constant uuid := 'a1b10000-0000-0000-0000-000000000005';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  original_published_by uuid;
  original_published_at timestamptz;
  enrollment_record record;
begin
  if exists (select 1 from public.activities where id = 'a1c20000-0000-0000-0000-000000000001') then
    return;
  end if;

  select published_by, published_at
  into original_published_by, original_published_at
  from public.learning_paths
  where id = path_id and status = 'published';

  if original_published_at is null then
    raise exception 'Trener 1-løpet % er ikke publisert: kjør 20261216_praksis_arbeidskrav.sql først', path_id;
  end if;

  update public.learning_paths
  set status = 'draft', published_by = null, published_at = null
  where id = path_id;

  update public.modules
  set sort_order = 4, before_session_number = null
  where id = praksis_module;

  insert into public.modules (id, learning_path_id, title, description, sort_order, before_session_number)
  values
    ('a1b10000-0000-0000-0000-000000000001', path_id, 'Treneren og spilleren', 'Leses før samling 1. Rollen din som trener, og hvordan barn og unge vokser og utvikler seg.', 1, 1),
    ('a1b10000-0000-0000-0000-000000000002', path_id, 'Golfteknikk', 'Leses før samling 1. Årsak og virkning i balltreffet: retning, skru og høyde.', 2, 1),
    ('a1b10000-0000-0000-0000-000000000003', path_id, 'Impact', 'Leses før samling 2. Hvordan du bygger øvelser som trener både golf og Life Skills.', 3, 2);

  insert into public.activities (
    id, learning_path_id, module_id, title, description, activity_type,
    completion_mode, external_url, learning_objectives, required, weight, sort_order
  )
  values
    ('a1c20000-0000-0000-0000-000000000001', path_id, 'a1b10000-0000-0000-0000-000000000001', 'Trenerrollen', 'Rollen som trener for unge golfspillere: relasjonen og de fem F-ene, kommunikasjon og tilbakemelding, en attraktiv treningshverdag med 7 av 10, og konkurranser. Erstatter NIFs e-læringer Trenerrollen og Relasjon.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-1/pensum/trenerrollen/', array['Beskrive trenerens roller og hvorfor relasjonen til spilleren kommer først.', 'Bruke 7 av 10 til å justere vanskelighetsgraden i økta.', 'Legge til rette for konkurranser som øvingsarena etter barneidrettsbestemmelsene.']::text[], false, 1, 1),
    ('a1c30000-0000-0000-0000-000000000001', path_id, 'a1b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Trenerrollen', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 2),
    ('a1c20000-0000-0000-0000-000000000002', path_id, 'a1b10000-0000-0000-0000-000000000001', 'Aldersrelatert trening 1', 'Skjelettet, musklene, utholdenhet og motorikk hos barn og unge, med vekstspurt og relativ alder: samme årgang, ulik kropp. Erstatter NIFs e-læring Aldersrelatert trening 1.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-1/pensum/aldersrelatert-1/', array['Forklare hvordan vekst og modning påvirker trening i barne- og ungdomsårene.', 'Tilpasse belastningen til spillere i vekstspurten.', 'Bruke kunnskap om motorisk utvikling i planleggingen av økter.']::text[], false, 1, 3),
    ('a1c30000-0000-0000-0000-000000000002', path_id, 'a1b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Aldersrelatert trening 1', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 4),
    ('a1c20000-0000-0000-0000-000000000003', path_id, 'a1b10000-0000-0000-0000-000000000002', 'Ballfluktslovene', 'Retning og høyde i ballflukten: face angle, club path, face to path, spin axis, dynamic loft, attack angle og launch angle, med levende modeller fra motoren.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-1/pensum/ballfluktslovene/', array['Forstå årsak og virkning i balltreffet: hvordan face angle, club path, dynamic loft og attack angle skaper retning, skru og høyde.']::text[], false, 1, 1),
    ('a1c30000-0000-0000-0000-000000000003', path_id, 'a1b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Ballfluktslovene', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 2),
    ('a1c20000-0000-0000-0000-000000000004', path_id, 'a1b10000-0000-0000-0000-000000000003', 'Impact', 'NGFs trenerveileder Impact: ferdighetsnivå, blokk og random, og press som tre tannhjul på samme øvelse, de fem Life Skills med film, og en hel økt på treningsgreenen.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-1/pensum/impact/', array['Velge én Life Skill og bygge en øvelse som krever den.', 'Justere ferdighetsnivå, blokk og random, og press hver for seg.', 'Skape fokus med oppmerkingen, ikke med ord.']::text[], false, 1, 1),
    ('a1c30000-0000-0000-0000-000000000004', path_id, 'a1b10000-0000-0000-0000-000000000003', 'Kontrollspørsmål: Impact', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 2);

  insert into public.question_versions (
    id, question_key, version_number, prompt, options, correct_option_id,
    points, created_by, created_at, published_at
  )
  values
    -- Trenerrollen
    ('a1d00000-0000-0000-0000-000000000001', 't1-trenerrollen-1', 1, 'Hvilke tre roller har du som trener for spillerne?', '[{"id": "a", "label": "Dommer, sjåfør og forelder"}, {"id": "b", "label": "Kunnskapsformidler, verdiformidler og rollemodell"}, {"id": "c", "label": "Instruktør, kaptein og selger"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000002', 't1-trenerrollen-2', 1, 'Hva er de fem F-ene?', '[{"id": "a", "label": "Fag, familie, fritid, fortid og fremtid"}, {"id": "b", "label": "Fart, fokus, form, flyt og forming"}, {"id": "c", "label": "Fair play, fellesskap, fysikk, ferdighet og framgang"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000003', 't1-trenerrollen-3', 1, 'En spiller klarer en øvelse fem av ti ganger. Hva sier 7 av 10?', '[{"id": "a", "label": "Gjør øvelsen vanskeligere"}, {"id": "b", "label": "Behold øvelsen til hun klarer ti av ti"}, {"id": "c", "label": "Gjør øvelsen lettere"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000004', 't1-trenerrollen-4', 1, 'Når når en korreksjon best fram?', '[{"id": "a", "label": "Mens spilleren slår, så hun kan rette det med en gang"}, {"id": "b", "label": "Etter slaget, konkret og om situasjonen, gjerne etter at du har spurt spilleren først"}, {"id": "c", "label": "Etter økta, samlet for hele gruppa"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000005', 't1-trenerrollen-5', 1, 'Til og med hvilket år regnes spillerne som barn i idretten?', '[{"id": "a", "label": "Året de fyller 12 år"}, {"id": "b", "label": "Året de fyller 10 år"}, {"id": "c", "label": "Året de fyller 15 år"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    -- Aldersrelatert trening 1
    ('a1d00000-0000-0000-0000-000000000006', 't1-aldersrelatert-1-1', 1, 'Når kommer vekstspurten, og hvem kommer først?', '[{"id": "a", "label": "I 14 til 18 års alder, guttene i snitt to år før jentene"}, {"id": "b", "label": "I 9 til 14 års alder, jentene i snitt to år før guttene"}, {"id": "c", "label": "Rundt 6 år, likt for jenter og gutter"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000007', 't1-aldersrelatert-1-2', 1, 'En spiller er midt i vekstspurten. Hva er rådet?', '[{"id": "a", "label": "Mer tøying og ekstra aktivitet, så kroppen tilpasser seg den nye lengden"}, {"id": "b", "label": "Øke styrke- og utholdenhetstreningen mens kroppen vokser"}, {"id": "c", "label": "Moderere den totale belastningen og prioritere teknikk, motorikk og mestring"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000008', 't1-aldersrelatert-1-3', 1, 'Hvor kommer det meste av styrkefremgangen hos barn fra?', '[{"id": "a", "label": "Bedre koordinasjon og et nervesystem som aktiverer musklene bedre"}, {"id": "b", "label": "Større muskler"}, {"id": "c", "label": "Flere hurtige muskelfibre"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000009', 't1-aldersrelatert-1-4', 1, 'Hvordan bør utholdenhet trenes for barn?', '[{"id": "a", "label": "Med jevn løping over lang tid"}, {"id": "b", "label": "Med systematisk anaerob trening"}, {"id": "c", "label": "Gjennom lek, der leken og lysten bestemmer intervallene, ikke klokka"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000010', 't1-aldersrelatert-1-5', 1, 'En 14-åring som har truffet godt, treffer plutselig dårlig etter å ha vokst mye. Hva kan det være?', '[{"id": "a", "label": "En hengsleperiode, som er midlertidig"}, {"id": "b", "label": "Tegn på at svingen må bygges om"}, {"id": "c", "label": "Manglende motivasjon"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    -- Ballfluktslovene
    ('a1d00000-0000-0000-0000-000000000011', 't1-ballfluktslovene-1', 1, 'Hva er face angle?', '[{"id": "a", "label": "Retningen køllehodet beveger seg i ved balltreffet"}, {"id": "b", "label": "Retningen bladet peker i balltreffet"}, {"id": "c", "label": "Loftet bladet har i balltreffet"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000012', 't1-ballfluktslovene-2', 1, 'Hvor starter ballen?', '[{"id": "a", "label": "Mellom face angle og club path, nærmest face angle"}, {"id": "b", "label": "Mellom face angle og club path, nærmest club path"}, {"id": "c", "label": "Alltid i retning club path"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000013', 't1-ballfluktslovene-3', 1, 'Bladet peker rett på mål, og club path er −4°. Hva gjør ballen for en høyrehendt spiller?', '[{"id": "a", "label": "Den går rett, fordi bladet peker på mål"}, {"id": "b", "label": "Den skrur til venstre"}, {"id": "c", "label": "Den skrur til høyre, fordi bladet er åpent i forhold til club path"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000014', 't1-ballfluktslovene-4', 1, 'Skaftet lener fram mot mål i treffet. Hva skjer med dynamic loft?', '[{"id": "a", "label": "Det blir mindre enn loftet kølla er laget med"}, {"id": "b", "label": "Det blir større enn loftet kølla er laget med"}, {"id": "c", "label": "Det er uendret"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000015', 't1-ballfluktslovene-5', 1, 'Hvorfor er det lettere å slå rett med en pitching wedge enn med driver?', '[{"id": "a", "label": "Wedgen har mindre face angle"}, {"id": "b", "label": "Driveren går lengre, så de samme gradene gir flere meter til siden"}, {"id": "c", "label": "Wedgen har alltid nøytral club path"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    -- Impact
    ('a1d00000-0000-0000-0000-000000000016', 't1-impact-1', 1, 'Hva er de tre tannhjulene i en øvelse?', '[{"id": "a", "label": "Teknikk, taktikk og strategi"}, {"id": "b", "label": "Les, planlegg og utfør"}, {"id": "c", "label": "Ferdighetsnivå, blokk eller random, og press"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000017', 't1-impact-2', 1, 'Hva er forskjellen på blokk og random trening?', '[{"id": "a", "label": "Blokk er samme sted og mål hver gang og trener utførelsen. Random bytter sted og mål og trener lesing og planlegging"}, {"id": "b", "label": "Blokk er trening alene, random er trening i gruppe"}, {"id": "c", "label": "Blokk er for øvede spillere, random for nybegynnere"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000018', 't1-impact-3', 1, 'Hva er forskjellen på å gjøre og å klare en øvelse?', '[{"id": "a", "label": "Å gjøre er med trener, å klare er uten"}, {"id": "b", "label": "Å gjøre er å slå. Å klare er å måtte lykkes for å kunne gå videre"}, {"id": "c", "label": "Det er to ord for det samme"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000019', 't1-impact-4', 1, 'Hvordan trener du en Life Skill, for eksempel mental utholdenhet?', '[{"id": "a", "label": "Du forklarer spilleren hvorfor ferdigheten er viktig"}, {"id": "b", "label": "Du gir ros hver gang spilleren treffer"}, {"id": "c", "label": "Du designer øvelsen så den krever ferdigheten, og veileder på situasjonene som oppstår"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000020', 't1-impact-5', 1, 'Hvor går skillet på stressnivåskalaen mellom Level 1–2 og Level 3–4?', '[{"id": "a", "label": "Mellom å øve med og å spille mot"}, {"id": "b", "label": "Mellom å trene inne og ute"}, {"id": "c", "label": "Mellom korte og lange slag"}]'::jsonb, 'a', 1, admin_id, now(), now());

  insert into public.quiz_definitions (
    id, activity_id, revision_number, title, pass_percent, max_attempts,
    retry_delay_hours, is_published, created_by, created_at, published_at
  )
  values
    ('a1e00000-0000-0000-0000-000000000001', 'a1c30000-0000-0000-0000-000000000001', 1, 'Kontrollspørsmål: Trenerrollen', 100, null, 0, true, admin_id, now(), now()),
    ('a1e00000-0000-0000-0000-000000000002', 'a1c30000-0000-0000-0000-000000000002', 1, 'Kontrollspørsmål: Aldersrelatert trening 1', 100, null, 0, true, admin_id, now(), now()),
    ('a1e00000-0000-0000-0000-000000000003', 'a1c30000-0000-0000-0000-000000000003', 1, 'Kontrollspørsmål: Ballfluktslovene', 100, null, 0, true, admin_id, now(), now()),
    ('a1e00000-0000-0000-0000-000000000004', 'a1c30000-0000-0000-0000-000000000004', 1, 'Kontrollspørsmål: Impact', 100, null, 0, true, admin_id, now(), now());

  insert into public.quiz_question_links (quiz_definition_id, question_version_id, sort_order)
  select
    format('a1e00000-0000-0000-0000-%s', lpad(((n - 1) / 5 + 1)::text, 12, '0'))::uuid,
    format('a1d00000-0000-0000-0000-%s', lpad(n::text, 12, '0'))::uuid,
    row_number() over (partition by (n - 1) / 5 order by n)
  from generate_series(1, 20) as n
  -- Fire av fem spørsmål brukes per tema (Sivert 29.12.2026).
  where n not in (2, 10, 15, 16);

  update public.learning_paths
  set status = 'published',
      published_by = original_published_by,
      published_at = original_published_at
  where id = path_id;

  for enrollment_record in
    select enrollment.id
    from public.enrollments as enrollment
    where enrollment.course_run_id = run_id
      and enrollment.status in ('active', 'completed')
  loop
    perform private.refresh_enrollment_progress(enrollment_record.id, path_id);
  end loop;
end;
$$;
