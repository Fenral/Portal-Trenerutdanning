-- Trener 2 · 2026: pensum fra Trenerløypa som læringsløp.
-- Hvert tema er en lenke til pensumsiden; portalen eier ikke innholdet.
-- Kilde for titler, beskrivelser og læringsmål:
-- https://trenerloypa.vercel.app/pensum/trenerloypa.json (nivå trener-2, samling «pensum»).
-- Inndelingen i fire deler og hva som leses før hvilken samling er et forslag.
-- Krever migrasjonen 20261215090000_activity_external_pensum.sql. Trygg å kjøre flere ganger.

do $$
declare
  run_id constant uuid := 'b1020000-0000-0000-0000-000000000001';
  path_id constant uuid := 'a2a00000-0000-0000-0000-000000000001';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  enrollment_record record;
begin
  if exists (select 1 from public.learning_paths where id = path_id) then
    return;
  end if;

  insert into public.learning_paths (id, course_run_id, title, status, created_by)
  values (path_id, run_id, 'Trener 2 · pensum', 'draft', admin_id);

  insert into public.modules (id, learning_path_id, title, description, sort_order)
  values
    ('a2b00000-0000-0000-0000-000000000001', path_id, 'Golfteknikk', 'Leses før samling 1. Grunnlaget for arbeidet med balltreff og sving på samlingen.', 1),
    ('a2b00000-0000-0000-0000-000000000002', path_id, 'Spilleren og treningen', 'Leses før samling 2. Juniorenes utvikling og hvordan treningen bygges opp.', 2),
    ('a2b00000-0000-0000-0000-000000000003', path_id, 'Banen', 'Leses før samling 3. Strategi og valg på banen.', 3),
    ('a2b00000-0000-0000-0000-000000000004', path_id, 'Helse og verdier', 'Kan leses når som helst i løpet av kurset. Erstatter e-læringene fra NIF og Antidoping Norge.', 4);

  insert into public.activities (
    id, learning_path_id, module_id, title, description, activity_type,
    completion_mode, external_url, learning_objectives, required, weight, sort_order
  )
  values
    ('a2c00000-0000-0000-0000-000000000001', path_id, 'a2b00000-0000-0000-0000-000000000001', 'D-plane', 'Balltreffet i tre dimensjoner: D-plane, spin axis, spin loft, treffpunkt og Trackman-tallene. Bygger på Ballfluktslovene (T1).', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/d-plane/', array['Lese balltreffet i tre dimensjoner og vite hva du ser etter på Trackman.']::text[], true, 1, 1),
    ('a2c00000-0000-0000-0000-000000000002', path_id, 'a2b00000-0000-0000-0000-000000000001', 'Svinggeometri', 'Swing plane, swing direction, low point, svingsenter og ballposisjon: hvordan buen gir club path og attack angle, og hvordan det påvirker balltreffet.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/svinggeometri/', array['Forstå hvordan svinggeometrien henger sammen og bestemmer club path og attack angle, og hvordan den påvirker balltreffet.']::text[], true, 1, 2),
    ('a2c00000-0000-0000-0000-000000000003', path_id, 'a2b00000-0000-0000-0000-000000000002', 'Juniorgolf', 'Utviklingstrappen, hvor norske juniorer står i dag og hva som skal til i trening, starttider og kostnader.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/juniorgolf/', array['Lese og forklare utviklingstrappens kategorier og handicapintervaller for alderen 9 til 19 år.', 'Bruke datagrunnlaget om norske juniorer til å beskrive nåsituasjonen og hvorfor andelen på kurven endrer seg med alderen.', 'Regne på behov for trening, starttider og kostnader ut fra anbefalt progresjon.']::text[], true, 1, 1),
    ('a2c00000-0000-0000-0000-000000000004', path_id, 'a2b00000-0000-0000-0000-000000000002', 'Treningslære og kroppen', 'Treningsprinsippene, belastning og restitusjon, arbeidskrav og kapasitet, og kroppen i arbeid: muskler, nerver, sirkulasjon og energi. Første del av NIFs Aldersrelatert trening 2.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/treningslaere-og-kroppen/', array['Forklare treningsprinsippene og forholdet mellom belastning og restitusjon.', 'Beskrive hvordan muskel-, nerve- og sirkulasjonssystemet og energiomsetningen virker ved trening.']::text[], true, 1, 2),
    ('a2c00000-0000-0000-0000-000000000005', path_id, 'a2b00000-0000-0000-0000-000000000002', 'Trening av egenskapene', 'Kondisjon og utholdenhet med intensitetssoner og øktmodeller, muskelstyrke, hurtighet og spenst. Andre del av NIFs Aldersrelatert trening 2.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/trening-av-egenskapene/', array['Velge intensitet og øktmodell ut fra alder og mål.', 'Forklare prinsippene for trening av muskelstyrke, hurtighet og spenst hos unge.']::text[], true, 1, 3),
    ('a2c00000-0000-0000-0000-000000000006', path_id, 'a2b00000-0000-0000-0000-000000000003', 'Banestrategi', 'Slagmønsteret på banen: ett slag, mønsteret, PEI og 80 %-ellipsen, lengde, bias og sikte, og hva det gjør med forventet score. Levende figurer fra banestrategimotoren.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/banestrategi/', array['Forklare at et slag er ett utfall fra et mønster, og lese mønsteret som PEI og 80 %-ellipse.', 'Se hvordan lengde, bias og sikte flytter og former mønsteret på hullet.', 'Velge kølle og siktelinje ut fra forventet score, ikke ut fra det beste slaget.']::text[], true, 1, 1),
    ('a2c00000-0000-0000-0000-000000000007', path_id, 'a2b00000-0000-0000-0000-000000000004', 'Sunn idrett for trenere', 'Vekst og utvikling, matkultur i idrettsmiljøet, for lite energi og REDs, spiseforstyrrelser og trenerens rolle i forebygging og bekymringssamtalen. Erstatter NIFs e-læring Sunn idrett for trenere.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/sunn-idrett/', array['Kjenne tegn på lav energitilgjengelighet og spiseforstyrrelser.', 'Vite hva treneren skal gjøre ved bekymring, og hva som ikke er trenerens oppgave.']::text[], true, 1, 1),
    ('a2c00000-0000-0000-0000-000000000008', path_id, 'a2b00000-0000-0000-0000-000000000004', 'Idrettsernæring 1', 'Idrettsernæringspyramiden, nok og variert mat, de tre B-ene og måltidsrytme for unge golfspillere. Erstatter NIFs e-læring Idrettsernæring 1.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/idrettsernaering-1/', array['Forklare grunnmuren i idrettsernæring for unge spillere.', 'Hjelpe spillerne å planlegge måltider rundt skole og trening.']::text[], true, 1, 2),
    ('a2c00000-0000-0000-0000-000000000009', path_id, 'a2b00000-0000-0000-0000-000000000004', 'Idrettsernæring 2', 'Mat rundt trening og på turneringsdagen, kosttilskudd, energidrikk og tegn på nok energi. Erstatter NIFs e-læring Idrettsernæring 2.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/idrettsernaering-2/', array['Gi råd om mat før, under og etter trening og på en turneringsdag.', 'Vurdere kosttilskudd og energidrikk kritisk.']::text[], true, 1, 3),
    ('a2c00000-0000-0000-0000-000000000010', path_id, 'a2b00000-0000-0000-0000-000000000004', 'Ren Utøver', 'Antidopingreglene, dopinglisten og legemidler, dopingkontrollen, kosttilskudd, helsekonsekvenser og trenerens ansvar. Erstatter Antidoping Norges e-kurs Ren Utøver.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/ren-utover/', array['Kjenne reglene og trenerens ansvar i antidopingarbeidet.', 'Vurdere risiko ved legemidler og kosttilskudd sammen med spilleren.']::text[], true, 1, 4);

  update public.learning_paths
  set status = 'published', published_by = admin_id, published_at = now()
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
