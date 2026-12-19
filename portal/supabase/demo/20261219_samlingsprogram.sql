-- Demodata for samlingssiden (Sivert 19.12.2026): fritekst og program med
-- klokkeslett og lenker på Trener 1 · Fana GK samling 1 og Trener 2 · 2026
-- samling 2. Kan kjøres flere ganger; faste id-er.

insert into public.course_session_notes (course_session_id, body, updated_by)
values
  ('f1010000-0000-0000-0005-000000000001',
   E'Vi møtes i klubbhuset på Fana GK fredag kl. 09.00. Ta med egne køller, regntøy og noe å skrive på.\n\nLunsj er inkludert alle dager. Gi beskjed til kurslæreren om allergier innen en uke før.',
   null),
  ('f1020000-0000-0000-0000-000000000002',
   E'Samlingen holdes på Elverum Golfklubb. Vi er ute på rangen hver dag, så kle deg etter været.\n\nLes D-plane og svinggeometri før du kommer. Overnatting ordner du selv.',
   null)
on conflict (course_session_id) do update set body = excluded.body;

delete from public.session_program_items
where course_session_id in (
  'f1010000-0000-0000-0005-000000000001',
  'f1020000-0000-0000-0000-000000000002'
);

insert into public.session_program_items
  (id, course_session_id, day, start_time, end_time, title, note, link_url)
values
  -- Trener 1 · Fana GK, samling 1 (24.–26. april 2026)
  ('d7b00000-0000-0000-0001-000000000001', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '09:00', '09:30', 'Velkommen og presentasjon av kurset', null, null),
  ('d7b00000-0000-0000-0001-000000000002', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '09:30', '11:30', 'Trenerrollen', 'Teori i klubbhuset', 'https://trenerloypa.vercel.app/trener-1/pensum/trenerrollen/'),
  ('d7b00000-0000-0000-0001-000000000003', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '11:30', '12:15', 'Lunsj', null, null),
  ('d7b00000-0000-0000-0001-000000000004', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '12:15', '15:00', 'Ballfluktslovene i praksis', 'På rangen', 'https://trenerloypa.vercel.app/trener-1/pensum/ballfluktslovene/'),
  ('d7b00000-0000-0000-0001-000000000005', 'f1010000-0000-0000-0005-000000000001', '2026-04-25', '09:00', '12:00', 'Impact og treffpunkt', null, 'https://trenerloypa.vercel.app/trener-1/pensum/impact/'),
  ('d7b00000-0000-0000-0001-000000000006', 'f1010000-0000-0000-0005-000000000001', '2026-04-25', '13:00', '16:00', 'Aldersrelatert trening', 'Praktisk økt med juniorer fra klubben', 'https://trenerloypa.vercel.app/trener-1/pensum/aldersrelatert-1/'),
  ('d7b00000-0000-0000-0001-000000000007', 'f1010000-0000-0000-0005-000000000001', '2026-04-26', '09:00', '12:00', 'Planlegge en treningsøkt', null, null),
  ('d7b00000-0000-0000-0001-000000000008', 'f1010000-0000-0000-0005-000000000001', '2026-04-26', '12:00', '13:00', 'Oppsummering og veien videre', 'Praksis i klubb og arbeidskrav', null),
  -- Trener 2 · 2026, samling 2 (1.–3. mai 2026)
  ('d7b00000-0000-0000-0002-000000000001', 'f1020000-0000-0000-0000-000000000002', '2026-05-01', '09:00', '12:00', 'D-plane', 'Teori og videoanalyse', 'https://trenerloypa.vercel.app/trener-2/pensum/d-plane/'),
  ('d7b00000-0000-0000-0002-000000000002', 'f1020000-0000-0000-0000-000000000002', '2026-05-01', '13:00', '16:00', 'Svinggeometri på rangen', null, 'https://trenerloypa.vercel.app/trener-2/pensum/svinggeometri/'),
  ('d7b00000-0000-0000-0002-000000000003', 'f1020000-0000-0000-0000-000000000002', '2026-05-02', '09:00', '12:00', 'Trening av egenskapene', null, 'https://trenerloypa.vercel.app/trener-2/pensum/trening-av-egenskapene/'),
  ('d7b00000-0000-0000-0002-000000000004', 'f1020000-0000-0000-0000-000000000002', '2026-05-02', '13:00', '16:00', 'Banestrategi', 'Ni hull med spillerne', 'https://trenerloypa.vercel.app/trener-2/pensum/banestrategi/'),
  ('d7b00000-0000-0000-0002-000000000005', 'f1020000-0000-0000-0000-000000000002', '2026-05-03', '09:00', '14:00', 'Juniorgolf og oppsummering', null, 'https://trenerloypa.vercel.app/trener-2/pensum/juniorgolf/');
