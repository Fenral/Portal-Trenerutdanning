-- Alle Trener 3-samlinger går fredag–søndag (Sivert 22.12.2026). Samling 1,
-- 4 og 5 lå bare på søndagen; de starter nå fredagen før, samme klokkeslett.
-- seed.sql er rettet likt, så fila trengs bare i en demodatabase som finnes.
--
-- KUN FOR DEMODATABASEN. Trygg å kjøre flere ganger: treffer bare samlinger
-- som starter og slutter på samme søndag.

update public.course_sessions as session
set starts_at = ((session.starts_at at time zone 'Europe/Oslo')
  - interval '2 days') at time zone 'Europe/Oslo'
where session.course_run_id in (
    'b1030000-0000-0000-0000-000000000001',
    'b1030000-0000-0000-0000-000000000002',
    'b1030000-0000-0000-0000-000000000003'
  )
  and session.session_type = 'regular'
  and extract(isodow from session.starts_at at time zone 'Europe/Oslo') = 7
  and (session.starts_at at time zone 'Europe/Oslo')::date
    = (session.ends_at at time zone 'Europe/Oslo')::date;
