-- Kurssted med ekte adresse og koordinater, slik at adminsiden
-- /admin/kurssteder kan vise kursene på kart og regne reisevei.
-- Feltene er valgfrie: et kurs uten koordinater vises i lista, ikke på kartet.

alter table public.course_runs
  add column location_address text,
  add column location_lat double precision,
  add column location_lng double precision;

alter table public.course_runs
  add constraint course_runs_location_address_length
    check (location_address is null or char_length(location_address) <= 200),
  add constraint course_runs_location_coordinates_pair
    check ((location_lat is null) = (location_lng is null)),
  add constraint course_runs_location_lat_range
    check (location_lat is null or location_lat between -90 and 90),
  add constraint course_runs_location_lng_range
    check (location_lng is null or location_lng between -180 and 180);

comment on column public.course_runs.location_address is
  'Gateadresse for kursstedet, f.eks. «Longebakke 45, 4042 Hafrsfjord».';
comment on column public.course_runs.location_lat is
  'Breddegrad (WGS84) for kursstedet. Settes sammen med location_lng.';
comment on column public.course_runs.location_lng is
  'Lengdegrad (WGS84) for kursstedet. Settes sammen med location_lat.';
