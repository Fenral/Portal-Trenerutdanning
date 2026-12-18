-- Demodata for tavla (Sivert 18.12.2026): noen beskjeder på Trener 2 og
-- Trener 3 slik at Hjem viser festet stripe og Tavle-kortet. Kan kjøres flere
-- ganger; faste id-er.

insert into public.course_announcements
  (id, course_run_id, author_profile_id, author_name, title, body, link_url, pinned, visible_until, created_at)
values
  ('d7a00000-0000-0000-0000-000000000001', 'b1030000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000004', 'Liv Trener 3 (kurslærer)',
   'Samling 5 starter kl. 09.00 i klubbhuset',
   'Vi starter med teori inne og går ut på rangen etter lunsj. Ta med egne køller og varme klær.',
   null, true, '2027-02-07', now() - interval '1 day'),
  ('d7a00000-0000-0000-0000-000000000002', 'b1030000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000004', 'Liv Trener 3 (kurslærer)',
   'Husk innleveringen før jul',
   'Planen for en inkluderende golføkt skal leveres senest 20. desember. Si fra i Meldinger om du trenger mer tid.',
   null, false, '2026-12-20', now() - interval '2 days'),
  ('d7a00000-0000-0000-0000-000000000003', 'b1030000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000001', 'Ada Admin (administrator)',
   'Portalen er åpen hele julen',
   'Kurslærerne svarer på meldinger igjen fra 4. januar.',
   null, false, '2027-01-04', now() - interval '9 days'),
  ('d7a00000-0000-0000-0000-000000000004', 'b1020000-0000-0000-0000-000000000001',
   'c0000000-0000-0000-0000-000000000003', 'Lise Trener 2 (kurslærer)',
   'Opptak fra webinaret om D-plane',
   'Opptaket ligger nå ute. Se det før du leverer arbeidskrav 2.',
   'https://golfforbundet.no', false, null, now() - interval '3 days')
on conflict (id) do nothing;
