-- Trener 3: pensum fra Trenerløypa i læringsløpet, med kontrollspørsmål.
-- Bestilt av Sivert 2026-12-20: «Legg inn alle scrollene» på
-- https://trenerloypa.vercel.app/trener-3/pensum i pensum på Trener 3, på
-- samme måte som Trener 1 og 2 (20261218_trener1_pensum.sql og
-- 20261215_trener2_pensum.sql): hvert tema er en lenke til pensumsiden og fem
-- kontrollspørsmål. Temaet er fullført når spørsmålene er bestått (80 %,
-- ubegrenset antall forsøk, ingen ventetid).
-- Kilde for titler, beskrivelser og læringsmål:
-- https://trenerloypa.vercel.app/pensum/trenerloypa.json (nivå trener-3,
-- samling «pensum»; Grepet har ingen læringsmål der, så de er hentet fra siden).
-- Spørsmålene er UTKAST skrevet ut fra pensumsidene 2026-12-20 og er ikke
-- faglig godkjent. Inndelingen i temaer og samlinger er også et forslag:
--   Ballflukt og treff (Fra treff til landing, Treffpunkt, Lie)   før samling 1
--   Leddene og grepet (Leddene og bladet, Grepet)                 før samling 2
--   Tall og belastning (Tallene lyver alene, Belastning og skader) før samling 3
--
-- Gjelder alle Trener 3-kullene som finnes: 2026–2027 (b1030000-…-01, faste
-- id-er), og 2027–2028 og 2025–2026 hvis de er laget
-- (20261220_for_studiestart.sql og 20261220_fullfort_kull.sql). Kjøres denne
-- fila først, tar kopieringen i de to filene med pensumet. Det avsluttede
-- kullet (2025–2026) får temaene huket av for alle deltakerne, så diplomene
-- og «Fullført» står.
--
-- KUN FOR DEMODATABASEN. Løpene er publisert og låst. Som i
-- 20261218_trener1_pensum.sql settes hvert løp kort til kladd i samme
-- transaksjon, slik at deltakernes fullføringer beholdes. I ekte drift skal
-- dette gjøres som en ny utgave av løpet.
-- Krever seed.sql og migrasjonene 20261215090000_activity_external_pensum.sql
-- og 20261216090000_module_before_session.sql. Trygg å kjøre flere ganger.

do $$
declare
  main_run constant uuid := 'b1030000-0000-0000-0000-000000000001';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  module_defs constant jsonb := '[
 {
  "key": "ballflukt",
  "title": "Ballflukt og treff",
  "description": "Leses før samling 1. Ballen fra treffet til den ligger stille: treffpunkt, spinn, landing og lien.",
  "sort": 6,
  "session": 1,
  "n": 1
 },
 {
  "key": "ledd",
  "title": "Leddene og grepet",
  "description": "Leses før samling 2. Hva leddene i armene gjør med køllebladet, og hvordan grepet setter dem.",
  "sort": 7,
  "session": 2,
  "n": 2
 },
 {
  "key": "trening",
  "title": "Tall og belastning",
  "description": "Leses før samling 3. Hvordan du leser tallene til en spiller, og styrer belastningen uke for uke.",
  "sort": 8,
  "session": 3,
  "n": 3
 }
]'::jsonb;
  theme_defs constant jsonb := '[
 {
  "n": 1,
  "module": "ballflukt",
  "title": "Fra treff til landing",
  "description": "Ballen fra treffet til den ligger stille: treffpunkt og gear effect, spin loft-fjellet, spin axis, landing angle og stopping power, og hvilke Trackman-tall som holder inne og ute.",
  "url": "https://trenerloypa.vercel.app/trener-3/pensum/fra-treff-til-landing/",
  "objectives": [
   "Forklare hvordan treffpunkt og kølledesign endrer spin rate og spin axis, og hvorfor spin rate ikke øker med spin loft uten grense.",
   "Forklare hvorfor samme face to path gir ulik kurve med ulike køller, og hva som får ballen til å stoppe.",
   "Vurdere hvilke Trackman-tall som kan brukes innendørs og utendørs, og lese spredning foran snitt."
  ],
  "questions": [
   "a3d00000-0000-0000-0000-000000000001",
   "a3d00000-0000-0000-0000-000000000002",
   "a3d00000-0000-0000-0000-000000000003",
   "a3d00000-0000-0000-0000-000000000004",
   "a3d00000-0000-0000-0000-000000000005"
  ]
 },
 {
  "n": 2,
  "module": "ballflukt",
  "title": "Treffpunkt",
  "description": "Hva høyt, lavt, tå- og hæltreff gjør med ballen med jern, driver og putter, hvordan kølledesign endrer det, og hva som flytter treffet.",
  "url": "https://trenerloypa.vercel.app/trener-3/pensum/treffpunkt/",
  "objectives": [
   "Lese spredningen på flaten og skille et nivå fra én spiller.",
   "Forklare hva høyt, lavt, tå og hæl gjør med launch angle, spin rate, kurve og lengde, og hvordan kølledesign endrer det (for eksempel hvorfor en hybrid kan være mer ustabil i retning enn et bladet 3-jern).",
   "Forklare hva som får treffet til å flytte seg."
  ],
  "questions": [
   "a3d00000-0000-0000-0000-000000000006",
   "a3d00000-0000-0000-0000-000000000007",
   "a3d00000-0000-0000-0000-000000000008",
   "a3d00000-0000-0000-0000-000000000009",
   "a3d00000-0000-0000-0000-000000000010"
  ]
 },
 {
  "n": 3,
  "module": "ballflukt",
  "title": "Lie",
  "description": "Hvordan lien endrer treffet og ballflukten: buen og bakken, oppstillingen i skråning, ballen over og under føttene, måling i skråning, gress mellom flaten og ballen, ballen i gresset og å lese lien.",
  "url": "https://trenerloypa.vercel.app/trener-3/pensum/lie/",
  "objectives": [
   "Deltakeren kan forklare hvordan lien endrer treffet, og forutsi ballflukten ut fra det."
  ],
  "questions": [
   "a3d00000-0000-0000-0000-000000000011",
   "a3d00000-0000-0000-0000-000000000012",
   "a3d00000-0000-0000-0000-000000000013",
   "a3d00000-0000-0000-0000-000000000014",
   "a3d00000-0000-0000-0000-000000000015"
  ]
 },
 {
  "n": 4,
  "module": "ledd",
  "title": "Leddene og bladet",
  "description": "Hva hvert ledd i venstre arm gjør med køllebladet i treffet, korridoren for én vinkel, og hva som skjer når et ledd er i ytterposisjon. Venstre arm og 7-jernet fra 3D-anatomimodellen.",
  "url": "https://trenerloypa.vercel.app/trener-3/pensum/leddene-og-bladet/",
  "objectives": [
   "Si hva hvert ledd i venstre arm gjør med køllebladet når det beveges alene: fleksjon og ekstensjon og ulnar og radial deviasjon i håndleddet, pronasjon og supinasjon i underarmen, rotasjon, abduksjon og adduksjon i skulderen.",
   "Forklare at en korridor er proffenes område for en vinkel, ikke en fasit, og at posisjoner må leses sammen.",
   "Vise at når ett ledd er i ytterposisjon, tar et annet ledd over for å levere bladet."
  ],
  "questions": [
   "a3d00000-0000-0000-0000-000000000016",
   "a3d00000-0000-0000-0000-000000000017",
   "a3d00000-0000-0000-0000-000000000018",
   "a3d00000-0000-0000-0000-000000000019",
   "a3d00000-0000-0000-0000-000000000020"
  ]
 },
 {
  "n": 5,
  "module": "ledd",
  "title": "Grepet",
  "description": "Grepet er der leddene starter: tre ledd per hånd, paradokset med samme håndledd fra P1 til P2, og samme face angle med ulike grep.",
  "url": "https://trenerloypa.vercel.app/trener-3/pensum/grepet/",
  "objectives": [
   "Forklare at styrken i grepet bæres av tre ledd per hånd, håndleddet, underarmen og skulderen, og ikke bare av hvor hendene ligger på grepet.",
   "Vise hvorfor leddet som gjør grepet sterkt i oppstillingen kan åpne bladet når armen beveges, og hva som må passe sammen for at bladet skal leveres.",
   "Lese et grep på en spiller og si hvilket ledd som gir styrken."
  ],
  "questions": [
   "a3d00000-0000-0000-0000-000000000021",
   "a3d00000-0000-0000-0000-000000000022",
   "a3d00000-0000-0000-0000-000000000023",
   "a3d00000-0000-0000-0000-000000000024",
   "a3d00000-0000-0000-0000-000000000025"
  ]
 },
 {
  "n": 6,
  "module": "trening",
  "title": "Tallene lyver alene",
  "description": "Hvorfor ett slag, ett snitt eller én runde sier lite, hvor mange slag som trengs, hva som er flaks og ferdighet, og hvorfor awful shots teller mest.",
  "url": "https://trenerloypa.vercel.app/trener-3/pensum/statistikk/",
  "objectives": [
   "Deltakeren kan forklare hvorfor snittet skjuler spredningen (club path ±6 gir snitt 0) og velge snitt, median eller standardavvik etter hva spørsmålet er.",
   "Deltakeren kan si hvor mange slag eller runder som trengs før et tall betyr noe, og skille et enkeltslag innenfor måleusikkerheten fra en tendens over N slag.",
   "Deltakeren kan skille flaks fra ferdighet i en turneringsrunde og forklare hvorfor putting er kategorien som sier minst om nivå over få runder.",
   "Deltakeren kan telle awful shots for en spiller og bruke tallet som mål i en treningsplan."
  ],
  "questions": [
   "a3d00000-0000-0000-0000-000000000026",
   "a3d00000-0000-0000-0000-000000000027",
   "a3d00000-0000-0000-0000-000000000028",
   "a3d00000-0000-0000-0000-000000000029",
   "a3d00000-0000-0000-0000-000000000030"
  ]
 },
 {
  "n": 7,
  "module": "trening",
  "title": "Belastning og skader",
  "description": "Skadebildet i golf, hvorfor endringen betyr mer enn mengden, vekstspurten, og en kontrollmetode i tre lag: tak, slagbudsjett og trafikklys.",
  "url": "https://trenerloypa.vercel.app/trener-3/pensum/belastning/",
  "objectives": [
   "Beskrive skadebildet i golf: overbelastning framfor uhell, korsryggen først, og forskjellen mellom menn, kvinner og unge elitespillere.",
   "Forklare hvorfor antall timer alene er et dårlig mål på belastning, og hvorfor endringen fra uke til uke og vekstspurten betyr mer enn nivået.",
   "Styre en spillers uke med tre lag: et tak på total trening, et slagbudsjett med grense for økning, og et trafikklys for smerte.",
   "Si hva metoden ikke kan, og når spilleren skal videre til fysioterapeut eller lege."
  ],
  "questions": [
   "a3d00000-0000-0000-0000-000000000031",
   "a3d00000-0000-0000-0000-000000000032",
   "a3d00000-0000-0000-0000-000000000033",
   "a3d00000-0000-0000-0000-000000000034",
   "a3d00000-0000-0000-0000-000000000035"
  ]
 }
]'::jsonb;
  target record;
  module_def jsonb;
  theme_def jsonb;
  module_ids jsonb;
  current_module uuid;
  next_sort integer;
  lesson_id uuid;
  quiz_id uuid;
  definition_id uuid;
  is_main boolean;
  enrollment_record record;
begin
  insert into public.question_versions (
    id, question_key, version_number, prompt, options, correct_option_id,
    points, created_by, created_at, published_at
  )
  values
    ('a3d00000-0000-0000-0000-000000000001', 't3-fra-treff-1', 1, 'Med driver treffes ballen lavt på slagflaten. Hva skjer med ballen?', '[{"id": "a", "label": "Høyere launch angle og mindre spinn"}, {"id": "b", "label": "Lavere launch angle og mer spinn"}, {"id": "c", "label": "Ingenting, treffhøyden betyr bare noe med jern"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000002', 't3-fra-treff-2', 1, 'Ballen treffes på tåa med driver. Hva slags spinn gir gear effect?', '[{"id": "a", "label": "Draw-spinn"}, {"id": "b", "label": "Fade-spinn"}, {"id": "c", "label": "Ingen sidespinn, bare mer backspin"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000003', 't3-fra-treff-3', 1, 'Hva skjer med spin rate når spin loft øker forbi toppunktet på spin loft-fjellet?', '[{"id": "a", "label": "Den fortsetter å stige så lenge loftet øker"}, {"id": "b", "label": "Den står stille på toppunktet"}, {"id": "c", "label": "Den faller igjen, fordi ballen glir gjennom hele treffet uten å gripe"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000004', 't3-fra-treff-4', 1, 'Face to path er den samme med driver og 6-jern. Hvilken kølle kurver mest?', '[{"id": "a", "label": "Driveren, fordi lav spin loft gir mer tilt på spin axis"}, {"id": "b", "label": "6-jernet, fordi det har mer loft"}, {"id": "c", "label": "Begge kurver like mye, fordi face to path er lik"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000005', 't3-fra-treff-5', 1, 'Ballen skal stoppe på kort lengde. Hva bør landing angle være ifølge Trackman?', '[{"id": "a", "label": "Flatere enn 30°"}, {"id": "b", "label": "Brattere enn 45°"}, {"id": "c", "label": "Det spiller ingen rolle så lenge spin rate er høy"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000006', 't3-treffpunkt-1', 1, 'Hvordan er spredningen mellom hæl og tå sammenlignet med spredningen i høyden på slagflaten?', '[{"id": "a", "label": "Mindre på alle nivåer"}, {"id": "b", "label": "Større hos proffer, mindre hos amatører"}, {"id": "c", "label": "Større på alle nivåer"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000007', 't3-treffpunkt-2', 1, 'Når kan du kalle et treff utenfor senter en tendens hos en spiller?', '[{"id": "a", "label": "Når du kjenner spillerens egen spredning over mange slag, og treffet ligger langt utenfor den"}, {"id": "b", "label": "Når treffet ligger utenfor ballens bredde fra senter"}, {"id": "c", "label": "Når to treff på rad havner samme sted"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000008', 't3-treffpunkt-3', 1, 'Hva koster et tå- eller hæltreff først og fremst med jern?', '[{"id": "a", "label": "Retning, fordi gear effect er stor"}, {"id": "b", "label": "Lengde"}, {"id": "c", "label": "Spinn, fordi tyngdepunktet ligger langt bak flaten"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000009', 't3-treffpunkt-4', 1, 'Du bruker face tape for å se treffet. Hva må du huske?', '[{"id": "a", "label": "Merket havner 2 til 4 mm for høyt, fordi ballen ruller opp flaten"}, {"id": "b", "label": "Merket havner for lavt, fordi ballen glir ned flaten"}, {"id": "c", "label": "Merket er like nøyaktig som Trackman"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000010', 't3-treffpunkt-5', 1, 'Hvilken årsak til at treffet flytter seg, er målt med dose og respons?', '[{"id": "a", "label": "Stivheten i skaftet"}, {"id": "b", "label": "Hvor sterkt grepet er"}, {"id": "c", "label": "Tee-høyden"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000011', 't3-lie-1', 1, 'Spilleren står vinkelrett på bakken i en oppoverbakke. Hva skjer med attack angle, dynamic loft og spin loft, målt mot horisonten?', '[{"id": "a", "label": "Attack angle og dynamic loft peker høyere, og spin loft står stille"}, {"id": "b", "label": "Spin loft øker like mye som helningen"}, {"id": "c", "label": "Alle tre er uendret"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000012', 't3-lie-2', 1, 'Ballen ligger over føttene for en høyrehendt spiller, og sålen følger bakken. Hvor peker slagflaten?', '[{"id": "a", "label": "Til høyre"}, {"id": "b", "label": "Til venstre"}, {"id": "c", "label": "Rett på mål, fordi svingen er den samme"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000013', 't3-lie-3', 1, 'Hvorfor peker slagflaten mer til siden med wedge enn med 7-jern i samme sidehelning?', '[{"id": "a", "label": "Wedgen har kortere skaft"}, {"id": "b", "label": "Wedgen svinges brattere"}, {"id": "c", "label": "Wedgen har mer loft i treffet"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000014', 't3-lie-4', 1, 'Du måler med Trackman i en skråning. Hva må du huske?', '[{"id": "a", "label": "Trackman måler mot horisonten, så helningen ligger inne i launch angle, attack angle og dynamic loft"}, {"id": "b", "label": "Trackman måler mot bakken, så helningen er trukket fra"}, {"id": "c", "label": "Trackman kan ikke brukes i skråning"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000015', 't3-lie-5', 1, 'Det kommer gress mellom slagflaten og ballen med wedge. Hva skjer?', '[{"id": "a", "label": "Ballen starter lavere og får mer spinn"}, {"id": "b", "label": "Ballen starter høyere og får mindre spinn"}, {"id": "c", "label": "Ingenting, gresset påvirker bare lengden"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000016', 't3-leddene-1', 1, 'Hva endrer fleksjon og ekstensjon i venstre håndledd mest i treffet?', '[{"id": "a", "label": "Face angle"}, {"id": "b", "label": "Dynamic loft"}, {"id": "c", "label": "Club path"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000017', 't3-leddene-2', 1, 'Hva endrer pronasjon og supinasjon i underarmen mest?', '[{"id": "a", "label": "Face angle"}, {"id": "b", "label": "Dynamic loft"}, {"id": "c", "label": "Begge like mye"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000018', 't3-leddene-3', 1, 'Hva er en korridor?', '[{"id": "a", "label": "Den posisjonen spilleren må være i for å treffe godt"}, {"id": "b", "label": "Svingbanen køllehodet følger i nedsvingen"}, {"id": "c", "label": "Området proffene ligger innenfor for én vinkel, ikke en fasit for spilleren din"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000019', 't3-leddene-4', 1, 'Venstre håndledd er utenfor korridoren i treffet. Hva sier det?', '[{"id": "a", "label": "At bladet er åpent"}, {"id": "b", "label": "Lite alene: andre ledd kan ha gjort opp for det, så posisjonene må leses sammen"}, {"id": "c", "label": "At spilleren må endre håndleddet først"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000020', 't3-leddene-5', 1, 'Underarmen er i ytterposisjon, og bladet er fortsatt åpent. Hva skjer?', '[{"id": "a", "label": "Et annet ledd, som skulderen eller håndleddet, tar over og leverer bladet"}, {"id": "b", "label": "Bladet forblir åpent, for ingen andre ledd kan lukke det"}, {"id": "c", "label": "Spilleren slipper kølla med høyre hånd"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000021', 't3-grepet-1', 1, 'Hva bærer styrken i grepet?', '[{"id": "a", "label": "Bare hvor hendene ligger på grepet"}, {"id": "b", "label": "Bare antall knoker spilleren ser"}, {"id": "c", "label": "Tre ledd per hånd: håndleddet, underarmen og skulderen"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000022', 't3-grepet-2', 1, 'Hva gjør ekstensjon i venstre håndledd med bladet i oppstillingen?', '[{"id": "a", "label": "Lukker face angle, men legger på loft"}, {"id": "b", "label": "Åpner face angle og tar loft av"}, {"id": "c", "label": "Endrer ingenting før armen beveger seg"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000023', 't3-grepet-3', 1, 'Hva skjer med det samme ekstenderte venstre håndleddet fra P1 til P2?', '[{"id": "a", "label": "Bladet dreies lukket om skaftet"}, {"id": "b", "label": "Bladet dreies åpent om skaftet, mer jo lenger armen kommer"}, {"id": "c", "label": "Bladet står som i oppstillingen"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000024', 't3-grepet-4', 1, 'Hva i høyre arm lukker bladet?', '[{"id": "a", "label": "Pronasjon i underarmen og innrotasjon i skulderen"}, {"id": "b", "label": "Supinasjon i underarmen og utrotasjon i skulderen"}, {"id": "c", "label": "Fleksjon i håndleddet"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000025', 't3-grepet-5', 1, 'To spillere har samme face angle i oppstillingen. Hva kan du si om grepet?', '[{"id": "a", "label": "De har samme grep"}, {"id": "b", "label": "De har samme knoker og V-er"}, {"id": "c", "label": "Styrken kan sitte i ulike ledd, og armen og loftet kan være ulike"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000026', 't3-statistikk-1', 1, 'Spiller A har club path fra −6° til +6°, og snittet er 0°. Hva sier det?', '[{"id": "a", "label": "Snittet skjuler spredningen: ikke ett slag lå på 0°"}, {"id": "b", "label": "Spilleren treffer målet"}, {"id": "c", "label": "Måleren har en fast feil"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000027', 't3-statistikk-2', 1, 'Ett vilt slag kommer med i målingen. Hvilket mål flytter seg nesten ikke?', '[{"id": "a", "label": "Snittet"}, {"id": "b", "label": "Standardavviket"}, {"id": "c", "label": "Medianen"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000028', 't3-statistikk-3', 1, 'Du vil vite snittet dobbelt så nøyaktig. Hvor mange slag trenger du?', '[{"id": "a", "label": "Dobbelt så mange"}, {"id": "b", "label": "Fire ganger så mange"}, {"id": "c", "label": "Ti ganger så mange"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000029', 't3-statistikk-4', 1, 'Hva er størst etter én turneringsrunde: flaks eller forskjellene i ferdighet?', '[{"id": "a", "label": "Flaksen"}, {"id": "b", "label": "Ferdigheten"}, {"id": "c", "label": "De er like store etter én runde"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000030', 't3-statistikk-5', 1, 'Hva er et awful shot?', '[{"id": "a", "label": "Et slag som havner utenfor fairway"}, {"id": "b", "label": "Et slag som koster mer enn 0,8 slag mot det som er forventet fra samme leie og avstand"}, {"id": "c", "label": "Et slag med club path over 6°"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000031', 't3-belastning-1', 1, 'Hvor stor del av skadene i golf er overbelastningsskader?', '[{"id": "a", "label": "Om lag fire av fem"}, {"id": "b", "label": "Om lag én av fem"}, {"id": "c", "label": "Om lag halvparten"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000032', 't3-belastning-2', 1, 'Hvilket område er oftest skadet i nesten alle grupper av golfspillere?', '[{"id": "a", "label": "Kneet"}, {"id": "b", "label": "Korsryggen"}, {"id": "c", "label": "Albuen"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000033', 't3-belastning-3', 1, 'Hva er det farligste med belastning?', '[{"id": "a", "label": "At nivået er høyt"}, {"id": "b", "label": "At spilleren slår mange driverslag"}, {"id": "c", "label": "Hoppet: en uke med mye mer enn spilleren er vant til"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000034', 't3-belastning-4', 1, 'Hvilken regel gjelder for organisert trening hos juniorer?', '[{"id": "a", "label": "Ikke flere timer i uka enn alderen i år, alle idretter til sammen"}, {"id": "b", "label": "Maks ti timer i uka uansett alder"}, {"id": "c", "label": "Ikke mer enn 500 baller i uka"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a3d00000-0000-0000-0000-000000000035', 't3-belastning-5', 1, 'Trafikklyset er rødt. Hva gjør du?', '[{"id": "a", "label": "Gir spilleren full hvile til smerten er borte"}, {"id": "b", "label": "Kutter fulle slag og beholder kort spill og putt, og sender spilleren videre hvis det varer"}, {"id": "c", "label": "Fortsetter planen og følger med"}]'::jsonb, 'b', 1, admin_id, now(), now())
  on conflict (id) do nothing;

  for target in
    select run.id as run_id, run.status as run_status, path.id as path_id,
      path.published_by, path.published_at
    from public.course_runs as run
    join public.learning_paths as path on path.course_run_id = run.id
    where run.id in (
        'b1030000-0000-0000-0000-000000000001',
        'b1030000-0000-0000-0000-000000000002',
        'b1030000-0000-0000-0000-000000000003'
      )
      and path.status = 'published'
    order by run.id
  loop
    if exists (
      select 1 from public.activities
      where learning_path_id = target.path_id
        and external_url like 'https://trenerloypa.vercel.app/trener-3/pensum/%'
    ) then
      continue;
    end if;

    is_main := target.run_id = main_run;

    update public.learning_paths
    set status = 'draft', published_by = null, published_at = null
    where id = target.path_id;

    -- seed.sql har et ekstra tema på plass 6, som demodatabasen ikke har.
    update public.modules set sort_order = 9
    where learning_path_id = target.path_id
      and sort_order = 6 and title = 'Fordypning';

    module_ids := '{}'::jsonb;
    for module_def in select * from jsonb_array_elements(module_defs) loop
      current_module := case when is_main
        then format('a3b20000-0000-0000-0000-%s', lpad(module_def->>'n', 12, '0'))::uuid
        else gen_random_uuid() end;
      module_ids := module_ids || jsonb_build_object(module_def->>'key', current_module);
      insert into public.modules (
        id, learning_path_id, title, description, sort_order, before_session_number
      )
      values (
        current_module, target.path_id, module_def->>'title', module_def->>'description',
        (module_def->>'sort')::integer, (module_def->>'session')::integer
      );
    end loop;

    for theme_def in select * from jsonb_array_elements(theme_defs) loop
      current_module := (module_ids->>(theme_def->>'module'))::uuid;
      select count(*) + 1 into next_sort
      from public.activities as existing
      where existing.module_id = current_module;
      if is_main then
        lesson_id := format('a3c20000-0000-0000-0000-%s', lpad(theme_def->>'n', 12, '0'))::uuid;
        quiz_id := format('a3c30000-0000-0000-0000-%s', lpad(theme_def->>'n', 12, '0'))::uuid;
        definition_id := format('a3e00000-0000-0000-0000-%s', lpad(theme_def->>'n', 12, '0'))::uuid;
      else
        lesson_id := gen_random_uuid();
        quiz_id := gen_random_uuid();
        definition_id := gen_random_uuid();
      end if;

      insert into public.activities (
        id, learning_path_id, module_id, title, description, activity_type,
        completion_mode, external_url, learning_objectives, required, weight, sort_order
      )
      values
        (lesson_id, target.path_id, current_module, theme_def->>'title',
          theme_def->>'description', 'lesson', 'reach_end', theme_def->>'url',
          array(select jsonb_array_elements_text(theme_def->'objectives')),
          false, 1, next_sort),
        (quiz_id, target.path_id, current_module,
          'Kontrollspørsmål: ' || (theme_def->>'title'), null, 'quiz', 'quiz_pass',
          null, '{}'::text[], true, 1, next_sort + 1);

      insert into public.quiz_definitions (
        id, activity_id, revision_number, title, pass_percent, max_attempts,
        retry_delay_hours, is_published, created_by, created_at, published_at
      )
      values (
        definition_id, quiz_id, 1, 'Kontrollspørsmål: ' || (theme_def->>'title'),
        100, null, 0, true, admin_id, now(), now()
      );

      insert into public.quiz_question_links (quiz_definition_id, question_version_id, sort_order)
      select definition_id, question.id::uuid,
        row_number() over (order by question.position)
      from jsonb_array_elements_text(theme_def->'questions')
        with ordinality as question(id, position)
      join public.question_versions as version on version.id = question.id::uuid
      -- Fire av fem spørsmål brukes per tema (Sivert 29.12.2026).
      where version.question_key not in (
        't3-fra-treff-3',
        't3-treffpunkt-5',
        't3-lie-5',
        't3-leddene-5',
        't3-grepet-5',
        't3-statistikk-5',
        't3-belastning-2'
      );
    end loop;

    update public.learning_paths
    set status = 'published',
        published_by = target.published_by,
        published_at = target.published_at
    where id = target.path_id;

    -- Det avsluttede kullet: alle har lest pensumet og bestått spørsmålene.
    if target.run_status = 'closed' then
      for enrollment_record in
        select enrollment.id, enrollment.profile_id
        from public.enrollments as enrollment
        where enrollment.course_run_id = target.run_id
          and enrollment.status in ('active', 'completed')
      loop
        insert into public.quiz_attempts (
          enrollment_id, course_run_id, learning_path_id, activity_id,
          quiz_definition_id, idempotency_key, question_version_ids,
          earned_points, possible_points, percent, passed, started_at,
          submitted_at
        )
        select enrollment_record.id, target.run_id, target.path_id,
          definition.activity_id, definition.id, gen_random_uuid(),
          array_agg(link.question_version_id order by link.sort_order),
          count(*), count(*), 100, true,
          '2025-02-10 19:00+01', '2025-02-10 19:20+01'
        from public.quiz_definitions as definition
        join public.activities as activity on activity.id = definition.activity_id
        join public.quiz_question_links as link on link.quiz_definition_id = definition.id
        where activity.learning_path_id = target.path_id
          and activity.external_url is null
          and activity.module_id in (select (value #>> '{}')::uuid from jsonb_each(module_ids))
        group by definition.id, definition.activity_id;

        insert into public.activity_completions (
          enrollment_id, course_run_id, learning_path_id, activity_id, source,
          completed_by, completed_at
        )
        select enrollment_record.id, target.run_id, target.path_id, activity.id,
          'system', enrollment_record.profile_id,
          timestamptz '2025-02-10 19:20+01'
            + make_interval(days => (module.before_session_number - 1) * 60)
        from public.activities as activity
        join public.modules as module on module.id = activity.module_id
        where activity.learning_path_id = target.path_id
          and module.id in (select (value #>> '{}')::uuid from jsonb_each(module_ids));
      end loop;
    end if;

    for enrollment_record in
      select enrollment.id
      from public.enrollments as enrollment
      where enrollment.course_run_id = target.run_id
        and enrollment.status in ('active', 'completed')
    loop
      perform private.refresh_enrollment_progress(enrollment_record.id, target.path_id);
    end loop;
  end loop;
end;
$$;
