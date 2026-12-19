-- Ekte adresser og koordinater for kursstedene i demoen (19.12.2026).
-- Kilder: OpenStreetMap/Nominatim (© OpenStreetMap-bidragsytere, ODbL),
-- Wikipedia «Liste over golfbaner i Norge» og klubbenes egne oppføringer.
-- Adressene kan rettes på /admin/kurssteder.
-- Krever migrasjonen 20261219140000_course_run_location.sql.

update public.course_runs r
set location_address = v.address,
    location_lat = v.lat,
    location_lng = v.lng
from (values
  ('Fana GK',         'Vestre Rå 82, 5239 Rådal',             60.2905, 5.3118),
  ('Stavanger GK',    'Longebakke 45, 4042 Hafrsfjord',       58.9580, 5.6625),
  ('Hardanger GK',    'Åsen, 5610 Øystese',                   60.3758, 6.1803),
  ('Aalesunds GK',    'Solnør gard, 6260 Skodje',             62.4875, 6.7303),
  ('Stjørdal GK',     'Hjelsengvegen, 7506 Stjørdal',         63.4874, 10.9313),
  ('Losby GK',        'Losbyveien 270, 1475 Finstadjordet',   59.8869, 10.9836),
  ('Hof GK',          'Kopstadlinna, 3090 Hof',               59.5384, 10.0880),
  ('Onsøy GK',        'Golfsvingen, 1626 Manstad',            59.2742, 10.7910),
  ('Kristiansand GK', 'Dvergsnesveien, 4639 Kristiansand',    58.1437, 8.0810),
  ('Kjekstad GK',     'Golfveien, 3440 Røyken',               59.7562, 10.3777),
  ('Oslo GK',         'Bogstad, 0757 Oslo',                   59.9617, 10.6398),
  ('Elverum',         'Starmoen, 2408 Elverum',               60.8747, 11.6691)
) as v(location_name, address, lat, lng)
where r.location_name = v.location_name;

-- Trener 2 holdes på Miklagard (Sivert 19.12.2026).
update public.course_runs
set location_name = 'Miklagard GK',
    location_address = 'Væringvegen 24, 2040 Kløfta',
    location_lat = 60.0734,
    location_lng = 11.1743
where id = 'b1020000-0000-0000-0000-000000000001';
