-- Alle tre Trener 2-samlingene går fredag–søndag (Sivert 27.12.2026).
-- Samling 1 og 3 lå bare på fredagen; de slutter nå søndag kl. 16, som
-- samling 2. seed.sql er rettet likt, så fila trengs bare i en demodatabase
-- som finnes.
--
-- KUN FOR DEMODATABASEN. Trygg å kjøre flere ganger: treffer bare samlinger
-- som starter og slutter på samme fredag.

update public.course_sessions as session
set ends_at = ((session.starts_at at time zone 'Europe/Oslo')::date
  + interval '2 days 16 hours') at time zone 'Europe/Oslo'
where session.course_run_id = 'b1020000-0000-0000-0000-000000000001'
  and session.session_type = 'regular'
  and extract(isodow from session.starts_at at time zone 'Europe/Oslo') = 5
  and (session.starts_at at time zone 'Europe/Oslo')::date
    = (session.ends_at at time zone 'Europe/Oslo')::date;

update public.course_runs
set ends_on = '2026-09-20'
where id = 'b1020000-0000-0000-0000-000000000001'
  and ends_on = '2026-09-18';
