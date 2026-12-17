-- Trener 2 · 2026: pensum fra Trenerløypa som læringsløp, med kontrollspørsmål.
-- Hvert tema er en lenke til pensumsiden (portalen eier ikke innholdet) og
-- fem kontrollspørsmål. Temaet er fullført når spørsmålene er bestått (80 %,
-- ubegrenset antall forsøk, ingen ventetid).
-- Kilde for titler, beskrivelser og læringsmål:
-- https://trenerloypa.vercel.app/pensum/trenerloypa.json (nivå trener-2, samling «pensum»).
-- Spørsmålene er UTKAST skrevet ut fra pensumsidene 2026-12-15 og er ikke
-- faglig godkjent. Inndelingen i fire deler er også et forslag.
-- Krever migrasjonen 20261215090000_activity_external_pensum.sql. Trygg å kjøre flere ganger.

do $$
declare
  run_id constant uuid := 'b1020000-0000-0000-0000-000000000001';
  path_id constant uuid := 'a2a00000-0000-0000-0000-000000000002';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  enrollment_record record;
begin
  if exists (select 1 from public.learning_paths where id = path_id) then
    return;
  end if;

  -- Første utgave (bare lenker, uten kontrollspørsmål) arkiveres der den finnes.
  update public.learning_paths
  set status = 'archived'
  where course_run_id = run_id and status = 'published';

  insert into public.learning_paths (id, course_run_id, title, status, created_by)
  values (path_id, run_id, 'Trener 2 · pensum', 'draft', admin_id);

  insert into public.modules (id, learning_path_id, title, description, sort_order)
  values
    ('a2b10000-0000-0000-0000-000000000001', path_id, 'Golfteknikk', 'Leses før samling 1. Grunnlaget for arbeidet med balltreff og sving på samlingen.', 1),
    ('a2b10000-0000-0000-0000-000000000002', path_id, 'Spilleren og treningen', 'Leses før samling 2. Juniorenes utvikling og hvordan treningen bygges opp.', 2),
    ('a2b10000-0000-0000-0000-000000000003', path_id, 'Banen', 'Leses før samling 3. Strategi og valg på banen.', 3),
    ('a2b10000-0000-0000-0000-000000000004', path_id, 'Helse og verdier', 'Kan leses når som helst i løpet av kurset. Erstatter e-læringene fra NIF og Antidoping Norge.', 4);

  insert into public.activities (
    id, learning_path_id, module_id, title, description, activity_type,
    completion_mode, external_url, learning_objectives, required, weight, sort_order
  )
  values
    ('a2c20000-0000-0000-0000-000000000001', path_id, 'a2b10000-0000-0000-0000-000000000001', 'D-plane', 'Balltreffet i tre dimensjoner: D-plane, spin axis, spin loft, treffpunkt og Trackman-tallene. Bygger på Ballfluktslovene (T1).', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/d-plane/', array['Lese balltreffet i tre dimensjoner og vite hva du ser etter på Trackman.']::text[], false, 1, 1),
    ('a2c30000-0000-0000-0000-000000000001', path_id, 'a2b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: D-plane', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 2),
    ('a2c20000-0000-0000-0000-000000000002', path_id, 'a2b10000-0000-0000-0000-000000000001', 'Svinggeometri', 'Swing plane, swing direction, low point, svingsenter og ballposisjon: hvordan buen gir club path og attack angle, og hvordan det påvirker balltreffet.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/svinggeometri/', array['Forstå hvordan svinggeometrien henger sammen og bestemmer club path og attack angle, og hvordan den påvirker balltreffet.']::text[], false, 1, 3),
    ('a2c30000-0000-0000-0000-000000000002', path_id, 'a2b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Svinggeometri', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 4),
    ('a2c20000-0000-0000-0000-000000000003', path_id, 'a2b10000-0000-0000-0000-000000000002', 'Juniorgolf', 'Utviklingstrappen, hvor norske juniorer står i dag og hva som skal til i trening, starttider og kostnader.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/juniorgolf/', array['Lese og forklare utviklingstrappens kategorier og handicapintervaller for alderen 9 til 19 år.', 'Bruke datagrunnlaget om norske juniorer til å beskrive nåsituasjonen og hvorfor andelen på kurven endrer seg med alderen.', 'Regne på behov for trening, starttider og kostnader ut fra anbefalt progresjon.']::text[], false, 1, 1),
    ('a2c30000-0000-0000-0000-000000000003', path_id, 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Juniorgolf', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 2),
    ('a2c20000-0000-0000-0000-000000000004', path_id, 'a2b10000-0000-0000-0000-000000000002', 'Treningslære og kroppen', 'Treningsprinsippene, belastning og restitusjon, arbeidskrav og kapasitet, og kroppen i arbeid: muskler, nerver, sirkulasjon og energi. Første del av NIFs Aldersrelatert trening 2.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/treningslaere-og-kroppen/', array['Forklare treningsprinsippene og forholdet mellom belastning og restitusjon.', 'Beskrive hvordan muskel-, nerve- og sirkulasjonssystemet og energiomsetningen virker ved trening.']::text[], false, 1, 3),
    ('a2c30000-0000-0000-0000-000000000004', path_id, 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Treningslære og kroppen', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 4),
    ('a2c20000-0000-0000-0000-000000000005', path_id, 'a2b10000-0000-0000-0000-000000000002', 'Trening av egenskapene', 'Kondisjon og utholdenhet med intensitetssoner og øktmodeller, muskelstyrke, hurtighet og spenst. Andre del av NIFs Aldersrelatert trening 2.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/trening-av-egenskapene/', array['Velge intensitet og øktmodell ut fra alder og mål.', 'Forklare prinsippene for trening av muskelstyrke, hurtighet og spenst hos unge.']::text[], false, 1, 5),
    ('a2c30000-0000-0000-0000-000000000005', path_id, 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Trening av egenskapene', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 6),
    ('a2c20000-0000-0000-0000-000000000006', path_id, 'a2b10000-0000-0000-0000-000000000003', 'Banestrategi', 'Slagmønsteret på banen: ett slag, mønsteret, PEI og 80 %-ellipsen, lengde, bias og sikte, og hva det gjør med forventet score. Levende figurer fra banestrategimotoren.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/banestrategi/', array['Forklare at et slag er ett utfall fra et mønster, og lese mønsteret som PEI og 80 %-ellipse.', 'Se hvordan lengde, bias og sikte flytter og former mønsteret på hullet.', 'Velge kølle og siktelinje ut fra forventet score, ikke ut fra det beste slaget.']::text[], false, 1, 1),
    ('a2c30000-0000-0000-0000-000000000006', path_id, 'a2b10000-0000-0000-0000-000000000003', 'Kontrollspørsmål: Banestrategi', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 2),
    ('a2c20000-0000-0000-0000-000000000007', path_id, 'a2b10000-0000-0000-0000-000000000004', 'Sunn idrett for trenere', 'Vekst og utvikling, matkultur i idrettsmiljøet, for lite energi og REDs, spiseforstyrrelser og trenerens rolle i forebygging og bekymringssamtalen. Erstatter NIFs e-læring Sunn idrett for trenere.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/sunn-idrett/', array['Kjenne tegn på lav energitilgjengelighet og spiseforstyrrelser.', 'Vite hva treneren skal gjøre ved bekymring, og hva som ikke er trenerens oppgave.']::text[], false, 1, 1),
    ('a2c30000-0000-0000-0000-000000000007', path_id, 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Sunn idrett for trenere', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 2),
    ('a2c20000-0000-0000-0000-000000000008', path_id, 'a2b10000-0000-0000-0000-000000000004', 'Idrettsernæring 1', 'Idrettsernæringspyramiden, nok og variert mat, de tre B-ene og måltidsrytme for unge golfspillere. Erstatter NIFs e-læring Idrettsernæring 1.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/idrettsernaering-1/', array['Forklare grunnmuren i idrettsernæring for unge spillere.', 'Hjelpe spillerne å planlegge måltider rundt skole og trening.']::text[], false, 1, 3),
    ('a2c30000-0000-0000-0000-000000000008', path_id, 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Idrettsernæring 1', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 4),
    ('a2c20000-0000-0000-0000-000000000009', path_id, 'a2b10000-0000-0000-0000-000000000004', 'Idrettsernæring 2', 'Mat rundt trening og på turneringsdagen, kosttilskudd, energidrikk og tegn på nok energi. Erstatter NIFs e-læring Idrettsernæring 2.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/idrettsernaering-2/', array['Gi råd om mat før, under og etter trening og på en turneringsdag.', 'Vurdere kosttilskudd og energidrikk kritisk.']::text[], false, 1, 5),
    ('a2c30000-0000-0000-0000-000000000009', path_id, 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Idrettsernæring 2', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 6),
    ('a2c20000-0000-0000-0000-000000000010', path_id, 'a2b10000-0000-0000-0000-000000000004', 'Ren Utøver', 'Antidopingreglene, dopinglisten og legemidler, dopingkontrollen, kosttilskudd, helsekonsekvenser og trenerens ansvar. Erstatter Antidoping Norges e-kurs Ren Utøver.', 'lesson', 'reach_end', 'https://trenerloypa.vercel.app/trener-2/pensum/ren-utover/', array['Kjenne reglene og trenerens ansvar i antidopingarbeidet.', 'Vurdere risiko ved legemidler og kosttilskudd sammen med spilleren.']::text[], false, 1, 7),
    ('a2c30000-0000-0000-0000-000000000010', path_id, 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Ren Utøver', null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 8);

  insert into public.question_versions (
    id, question_key, version_number, prompt, options, correct_option_id,
    points, created_by, created_at, published_at
  )
  values
    ('a2d00000-0000-0000-0000-000000000001', 't2-d-plane-1', 1, 'Hva er D-plane?', '[{"id": "a", "label": "Planet skaftet beveger seg i gjennom nedsvingen"}, {"id": "b", "label": "Planet mellom retningen slagflaten peker og retningen køllehodet beveger seg i treffet"}, {"id": "c", "label": "Vinkelen mellom skaftet og bakken i treffet"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000002', 't2-d-plane-2', 1, 'Mer spin loft med samme club speed gir …', '[{"id": "a", "label": "mer spinn, høyere launch og mindre ball speed"}, {"id": "b", "label": "mer spinn, lavere launch og mer ball speed"}, {"id": "c", "label": "mindre spinn, høyere launch og mer ball speed"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000003', 't2-d-plane-3', 1, 'Samme face to path med wedge og driver. Hvilken kølle skrur ballen mest, og hvorfor?', '[{"id": "a", "label": "Wedgen, fordi mer loft gir mer spinn"}, {"id": "b", "label": "De skrur like mye, fordi face to path alene bestemmer kurven"}, {"id": "c", "label": "Driveren, fordi lite spin loft gjør at D-plane vipper mer"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000004', 't2-d-plane-4', 1, 'Skaftet står flatere i treffet enn kølla er laget for, så tåa kommer opp. Hva skjer med slagflaten for en høyrehendt spiller?', '[{"id": "a", "label": "Den peker mer mot venstre, og mest med køller med mye loft"}, {"id": "b", "label": "Den peker mer mot høyre, og mest med køller med lite loft"}, {"id": "c", "label": "Retningen er uendret, bare loftet øker"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000005', 't2-d-plane-5', 1, 'En høyrehendt spiller treffer driveren mot tåa. Face angle og club path er 0°. Hva gjør ballen?', '[{"id": "a", "label": "Den starter til venstre og skrur mot høyre"}, {"id": "b", "label": "Den starter til høyre og skrur tilbake mot venstre"}, {"id": "c", "label": "Den går rett, men kortere"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000006', 't2-svinggeometri-1', 1, 'Hva er low point?', '[{"id": "a", "label": "Punktet der køllehodet treffer ballen"}, {"id": "b", "label": "Det laveste punktet hendene har i nedsvingen"}, {"id": "c", "label": "Det laveste punktet på svingbuen, målt før eller etter ballen"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000007', 't2-svinggeometri-2', 1, 'Kølla treffer ballen før low point. Hva stemmer da?', '[{"id": "a", "label": "Attack angle er negativ og club path positiv"}, {"id": "b", "label": "Attack angle er positiv og club path negativ"}, {"id": "c", "label": "Attack angle og club path er begge null"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000008', 't2-svinggeometri-3', 1, 'Spilleren flytter svingsenteret mot mål uten å flytte ballen. Hva skjer?', '[{"id": "a", "label": "Attack angle blir mer positiv og club path mer negativ"}, {"id": "b", "label": "Attack angle blir mer negativ og club path mer positiv"}, {"id": "c", "label": "Ingenting, fordi buen er den samme"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000009', 't2-svinggeometri-4', 1, 'Hva er forskjellen på swing direction og club path?', '[{"id": "a", "label": "Det er to navn på det samme"}, {"id": "b", "label": "Swing direction måles fra siden, club path ovenfra"}, {"id": "c", "label": "Swing direction er hvor hele buen peker, club path er retningen køllehodet har i treffet"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000010', 't2-svinggeometri-5', 1, 'Svingsenteret flyttes like mye med wedge og med driver. Hva endres mest?', '[{"id": "a", "label": "Attack angle med wedgen og club path med driveren"}, {"id": "b", "label": "Club path med wedgen og attack angle med driveren"}, {"id": "c", "label": "Begge tallene endres like mye med begge køllene"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000011', 't2-juniorgolf-1', 1, 'Hva setter utviklingstrappen opp mot hverandre?', '[{"id": "a", "label": "Antall treningstimer og alder"}, {"id": "b", "label": "Handicap og alder fra 9 til 19 år"}, {"id": "c", "label": "Turneringsresultater og handicap"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000012', 't2-juniorgolf-2', 1, 'Hvor stor andel av juniorene i NGF-registeret lå på eller over utviklingskurven i 2025?', '[{"id": "a", "label": "Under 3 prosent"}, {"id": "b", "label": "Omtrent 13 prosent"}, {"id": "c", "label": "Omtrent en tredjedel"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000013', 't2-juniorgolf-3', 1, 'En junior ligger under utviklingskurven. Hva stemmer?', '[{"id": "a", "label": "Junioren er i faresonen"}, {"id": "b", "label": "Junioren regnes som Talent og toppidrett"}, {"id": "c", "label": "Det er ikke det samme som å være i faresonen"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000014', 't2-juniorgolf-4', 1, 'Hvordan endrer anbefalt trening seg med alderen?', '[{"id": "a", "label": "Den er lik for alle fra 9 til 19 år"}, {"id": "b", "label": "Den øker: flere treningsuker, flere baller og flere runder i uken"}, {"id": "c", "label": "Den går ned når skolen krever mer"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000015', 't2-juniorgolf-5', 1, 'Hvor stor del av starttidene har juniorer under 20 år?', '[{"id": "a", "label": "Omtrent én av 18"}, {"id": "b", "label": "Omtrent én av 3"}, {"id": "c", "label": "Omtrent halvparten"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000016', 't2-treningslaere-og-kroppen-1', 1, 'Hva betyr spesifisitet som treningsprinsipp?', '[{"id": "a", "label": "Alle i gruppa trener likt"}, {"id": "b", "label": "Tren mest mulig variert uten en fast plan"}, {"id": "c", "label": "Tren på det spilleren skal bli god på"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000017', 't2-treningslaere-og-kroppen-2', 1, 'Hva skjer når belastning og restitusjon ikke står i forhold til hverandre?', '[{"id": "a", "label": "For lite hvile gir overtrening, for mye hvile gir liten effekt"}, {"id": "b", "label": "For lite hvile gir raskere framgang"}, {"id": "c", "label": "Hvile betyr lite for unge spillere"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000018', 't2-treningslaere-og-kroppen-3', 1, 'Hva sier prinsippet om progresjon?', '[{"id": "a", "label": "Jo bedre trent spilleren er, desto mindre skal til"}, {"id": "b", "label": "Jo bedre trent spilleren er, desto mer skal til"}, {"id": "c", "label": "Samme trening gir samme framgang uansett nivå"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000019', 't2-treningslaere-og-kroppen-4', 1, 'Når er en muskel sterkest?', '[{"id": "a", "label": "Når den blir kortere mens den arbeider"}, {"id": "b", "label": "Når den holder samme lengde"}, {"id": "c", "label": "Når den bremser, altså blir lengre mens den arbeider"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000020', 't2-treningslaere-og-kroppen-5', 1, 'Hva er hovedgrunnen til at oksygenopptaket øker med trening?', '[{"id": "a", "label": "Hjertets slagvolum øker"}, {"id": "b", "label": "Lungene blir større"}, {"id": "c", "label": "Makspulsen øker"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000021', 't2-trening-av-egenskapene-1', 1, 'Hva er forskjellen på kondisjon og utholdenhet?', '[{"id": "a", "label": "Det er to ord for det samme"}, {"id": "b", "label": "Kondisjon er det maksimale oksygenopptaket, utholdenhet er å holde prestasjonen gjennom aktiviteten"}, {"id": "c", "label": "Utholdenhet er det maksimale oksygenopptaket, kondisjon er å holde prestasjonen gjennom aktiviteten"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000022', 't2-trening-av-egenskapene-2', 1, 'Hva er viktigst for barn?', '[{"id": "a", "label": "Utholdenhet. Vekten på kondisjon øker fra 15 til 16 år"}, {"id": "b", "label": "Maksimal kondisjon fra 9 år"}, {"id": "c", "label": "Maksimal styrke før puberteten"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000023', 't2-trening-av-egenskapene-3', 1, 'Hva stemmer om trening med høy intensitet?', '[{"id": "a", "label": "Den gir liten effekt for unge"}, {"id": "b", "label": "Den skal alltid kjøres til total utmattelse"}, {"id": "c", "label": "Den gir mye effekt på kort tid, men skal ikke kjøres til total utmattelse"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000024', 't2-trening-av-egenskapene-4', 1, 'Hva bør styrketrening for barn og unge legge vekt på?', '[{"id": "a", "label": "Tunge løft for maksimal styrke så tidlig som mulig"}, {"id": "b", "label": "Allsidig utvikling og teknikk, og lite maksimal styrke"}, {"id": "c", "label": "Ingenting, styrketrening bør vente til de er voksne"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000025', 't2-trening-av-egenskapene-5', 1, 'Hvordan legges hurtighetstrening opp?', '[{"id": "a", "label": "4 til 8 korte drag med høy innsats og gode pauser, høyst 1 til 2 ganger i uken"}, {"id": "b", "label": "Mange lange drag med korte pauser, hver dag"}, {"id": "c", "label": "Rolig tempo over lang tid"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000026', 't2-banestrategi-1', 1, 'Hvordan bør et slag på banen vurderes?', '[{"id": "a", "label": "Ut fra hvor ballen endte"}, {"id": "b", "label": "Ut fra det beste slaget spilleren kan slå"}, {"id": "c", "label": "Som ett utfall fra et mønster: vurder valget, ikke utfallet"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000027', 't2-banestrategi-2', 1, 'Hva er PEI?', '[{"id": "a", "label": "Gjennomsnittlig bom delt på lengden på slaget"}, {"id": "b", "label": "Andelen fairwaytreff i en runde"}, {"id": "c", "label": "Avstanden til flagget etter innspillet"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000028', 't2-banestrategi-3', 1, 'En spiller har PEI 7 %. Snittbommen er 7 meter på 100 meter. Hva er den på 200 meter?', '[{"id": "a", "label": "7 meter"}, {"id": "b", "label": "14 meter"}, {"id": "c", "label": "28 meter"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000029', 't2-banestrategi-4', 1, 'Hva gjør bias med slagmønsteret?', '[{"id": "a", "label": "Det gjør mønsteret større"}, {"id": "b", "label": "Det gjør mønsteret mindre"}, {"id": "c", "label": "Det flytter hele mønsteret uten å endre spredningen"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000030', 't2-banestrategi-5', 1, 'Mønsteret til spilleren er større enn greenen. Hva er ofte det beste siktet?', '[{"id": "a", "label": "Midten av greenen"}, {"id": "b", "label": "Flagget"}, {"id": "c", "label": "Den siden av greenen som har mest fare"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000031', 't2-sunn-idrett-1', 1, 'Du er bekymret for en spiller. Hva gjør du?', '[{"id": "a", "label": "Venter til du er helt sikker"}, {"id": "b", "label": "Tar tak tidlig og ber om en samtale, og prøver igjen hvis du blir avvist"}, {"id": "c", "label": "Spør lagkameratene om hva de har sett"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000032', 't2-sunn-idrett-2', 1, 'Hva er rollen din når en spiller strever med mat og kropp?', '[{"id": "a", "label": "Du er støtte, ikke behandler, og skal ikke sitte med bekymringen alene"}, {"id": "b", "label": "Du lager en kostplan og følger den opp"}, {"id": "c", "label": "Du holder det for deg selv så spilleren ikke mister tilliten"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000033', 't2-sunn-idrett-3', 1, 'Når er det særlig viktig å følge med?', '[{"id": "a", "label": "Bare i konkurransesesongen"}, {"id": "b", "label": "Bare hos spillere som satser mot toppen"}, {"id": "c", "label": "I puberteten og overgangen til senior, ved slanking og ved skade eller sykdom"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000034', 't2-sunn-idrett-4', 1, 'Hva er rådet om å kommentere kropp?', '[{"id": "a", "label": "Positive kommentarer er alltid bra"}, {"id": "b", "label": "Ikke kommenter din egen eller andres kropp, verken positivt eller negativt"}, {"id": "c", "label": "Kommenter bare kroppen til de som presterer godt"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000035', 't2-sunn-idrett-5', 1, 'Helsen til en ung spiller er i fare. Hva gjør du?', '[{"id": "a", "label": "Informerer foreldrene, og sier til spilleren hvem du kontakter og hva du vil si"}, {"id": "b", "label": "Lover spilleren at ingen får vite noe"}, {"id": "c", "label": "Kontakter foreldrene uten å si det til spilleren"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000036', 't2-idrettsernaering-1-1', 1, 'Hva er grunnmuren i idrettsernæring?', '[{"id": "a", "label": "Kosttilskudd tilpasset idretten"}, {"id": "b", "label": "Måltidet rett før konkurranse"}, {"id": "c", "label": "Hverdagskosten: nok mat, variert mat og god måltidsrytme"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000037', 't2-idrettsernaering-1-2', 1, 'Hva er de tre B-ene i hvert måltid?', '[{"id": "a", "label": "Bensin, beskyttelse og byggesteiner"}, {"id": "b", "label": "Brød, bær og bønner"}, {"id": "c", "label": "Balanse, begrensning og belønning"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000038', 't2-idrettsernaering-1-3', 1, 'Hva stemmer om protein for unge spillere?', '[{"id": "a", "label": "Unge som trener mye, trenger proteinpulver"}, {"id": "b", "label": "Vanlig mat gir nok, og overskuddet blir ikke til muskler"}, {"id": "c", "label": "Jo mer protein, desto mer muskler"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000039', 't2-idrettsernaering-1-4', 1, 'Hvilken måltidsrytme anbefales?', '[{"id": "a", "label": "Tre store måltider uten noe imellom"}, {"id": "b", "label": "Å spise bare når man er sulten"}, {"id": "c", "label": "Fire hovedmåltider og 1 til 3 mellommåltider, omtrent hver tredje til fjerde time"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000040', 't2-idrettsernaering-1-5', 1, 'En spiller har trening rett etter skolen. Hva er rådet?', '[{"id": "a", "label": "Et mellommåltid før økta"}, {"id": "b", "label": "Å vente med mat til etter treningen"}, {"id": "c", "label": "En energidrikk på vei til trening"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000041', 't2-idrettsernaering-2-1', 1, 'Hva bør spilleren spise før trening?', '[{"id": "a", "label": "Mest protein, rett før økta"}, {"id": "b", "label": "Mye karbohydrater, en til tre timer før"}, {"id": "c", "label": "Ingenting, trening på tom mage gir best effekt"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000042', 't2-idrettsernaering-2-2', 1, 'Hva bør spilleren spise etter trening?', '[{"id": "a", "label": "Karbohydrater og proteiner, og raskt når neste økt er snart"}, {"id": "b", "label": "Bare vann de første timene"}, {"id": "c", "label": "Ingenting før neste hovedmåltid"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000043', 't2-idrettsernaering-2-3', 1, 'Hva stemmer om kreatin for ungdom?', '[{"id": "a", "label": "Det anbefales fra 13 år"}, {"id": "b", "label": "Det er nødvendig for styrkeframgang"}, {"id": "c", "label": "Det har ingen bevist effekt hos ungdom og anbefales ikke"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000044', 't2-idrettsernaering-2-4', 1, 'Hva stemmer om energidrikk?', '[{"id": "a", "label": "Det er det samme som sportsdrikk"}, {"id": "b", "label": "Det er ikke anbefalt for unge, og er ikke det samme som sportsdrikk"}, {"id": "c", "label": "Det passer godt før en turneringsrunde"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000045', 't2-idrettsernaering-2-5', 1, 'Hva er tegn på at en spiller får i seg nok energi?', '[{"id": "a", "label": "Godt humør, god søvn og konsentrasjon, overskudd, frisk og skadefri"}, {"id": "b", "label": "Jevn vektnedgang gjennom sesongen"}, {"id": "c", "label": "At spilleren alltid er sliten etter trening"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000046', 't2-ren-utover-1', 1, 'Hvem gjelder dopingreglene for?', '[{"id": "a", "label": "Bare utøvere på toppnivå"}, {"id": "b", "label": "Bare utøvere over 18 år"}, {"id": "c", "label": "Alle medlemmer av NIF og alle på organisert trening og konkurranser i NIFs regi, uansett nivå"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000047', 't2-ren-utover-2', 1, 'Hva kan være et brudd på dopingreglene?', '[{"id": "a", "label": "Bare en positiv prøve"}, {"id": "b", "label": "Også bruk, å unndra seg kontroll, å manipulere en prøve, å omsette eller besitte, og å true en varsler"}, {"id": "c", "label": "Bare det som skjer i konkurranse"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000048', 't2-ren-utover-3', 1, 'Hva betyr fargene i legemiddelsøket?', '[{"id": "a", "label": "Grønt er tillatt, gult betyr sjekk nærmere, rødt er forbudt"}, {"id": "b", "label": "Grønt er reseptfritt, gult er reseptbelagt, rødt er narkotika"}, {"id": "c", "label": "Grønt er for barn, gult for ungdom, rødt for voksne"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000049', 't2-ren-utover-4', 1, 'Hva stemmer om kosttilskudd og doping?', '[{"id": "a", "label": "Tilskudd kjøpt i norsk butikk er uten risiko"}, {"id": "b", "label": "Treneren har ansvaret hvis spilleren ikke visste om stoffet"}, {"id": "c", "label": "All bruk gir en risiko, og spilleren har alltid ansvaret"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a2d00000-0000-0000-0000-000000000050', 't2-ren-utover-5', 1, 'En spiller spør deg om hun bør bruke et kosttilskudd. Hva gjør du?', '[{"id": "a", "label": "Anbefaler det du bruker selv"}, {"id": "b", "label": "Henviser til lege eller ernæringsfysiolog"}, {"id": "c", "label": "Ber henne spørre selgeren i butikken"}]'::jsonb, 'b', 1, admin_id, now(), now());

  insert into public.quiz_definitions (
    id, activity_id, revision_number, title, pass_percent, max_attempts,
    retry_delay_hours, is_published, created_by, created_at, published_at
  )
  values
    ('a2e00000-0000-0000-0000-000000000001', 'a2c30000-0000-0000-0000-000000000001', 1, 'Kontrollspørsmål: D-plane', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000002', 'a2c30000-0000-0000-0000-000000000002', 1, 'Kontrollspørsmål: Svinggeometri', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000003', 'a2c30000-0000-0000-0000-000000000003', 1, 'Kontrollspørsmål: Juniorgolf', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000004', 'a2c30000-0000-0000-0000-000000000004', 1, 'Kontrollspørsmål: Treningslære og kroppen', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000005', 'a2c30000-0000-0000-0000-000000000005', 1, 'Kontrollspørsmål: Trening av egenskapene', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000006', 'a2c30000-0000-0000-0000-000000000006', 1, 'Kontrollspørsmål: Banestrategi', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000007', 'a2c30000-0000-0000-0000-000000000007', 1, 'Kontrollspørsmål: Sunn idrett for trenere', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000008', 'a2c30000-0000-0000-0000-000000000008', 1, 'Kontrollspørsmål: Idrettsernæring 1', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000009', 'a2c30000-0000-0000-0000-000000000009', 1, 'Kontrollspørsmål: Idrettsernæring 2', 80, null, 0, true, admin_id, now(), now()),
    ('a2e00000-0000-0000-0000-000000000010', 'a2c30000-0000-0000-0000-000000000010', 1, 'Kontrollspørsmål: Ren Utøver', 80, null, 0, true, admin_id, now(), now());

  insert into public.quiz_question_links (quiz_definition_id, question_version_id, sort_order)
  values
    ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000001', 1),
    ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000002', 2),
    ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000003', 3),
    ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000004', 4),
    ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000005', 5),
    ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000006', 1),
    ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000007', 2),
    ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000008', 3),
    ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000009', 4),
    ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000010', 5),
    ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000011', 1),
    ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000012', 2),
    ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000013', 3),
    ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000014', 4),
    ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000015', 5),
    ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000016', 1),
    ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000017', 2),
    ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000018', 3),
    ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000019', 4),
    ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000020', 5),
    ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000021', 1),
    ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000022', 2),
    ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000023', 3),
    ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000024', 4),
    ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000025', 5),
    ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000026', 1),
    ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000027', 2),
    ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000028', 3),
    ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000029', 4),
    ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000030', 5),
    ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000031', 1),
    ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000032', 2),
    ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000033', 3),
    ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000034', 4),
    ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000035', 5),
    ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000036', 1),
    ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000037', 2),
    ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000038', 3),
    ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000039', 4),
    ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000040', 5),
    ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000041', 1),
    ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000042', 2),
    ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000043', 3),
    ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000044', 4),
    ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000045', 5),
    ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000046', 1),
    ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000047', 2),
    ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000048', 3),
    ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000049', 4),
    ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000050', 5);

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
