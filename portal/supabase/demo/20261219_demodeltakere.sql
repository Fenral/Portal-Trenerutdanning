-- Oppdiktede deltakere til demonstrasjonen 21.12.2026: fyller hvert Trener 1-kurs
-- til 20 deltakere og Trener 2 til 35 (Trener 3 har 20 fra før). Navn, e-post
-- (@nivaa.invalid) og klubbvalg er tilfeldig generert og tilhører ingen ekte
-- personer. Progresjon og oppmøte er spredt slik at rapporter, kart og
-- kurslærerens oversikt har noe å vise. Kan kjøres flere ganger.
-- Krever: 20261219_trener1_steder.sql (de elleve Trener 1-kursene).
begin;

create temporary table demo_people (
  id uuid primary key,
  display_name text not null,
  email text not null,
  club_name text not null,
  birth_year smallint not null,
  gender text not null,
  course_run_id uuid not null,
  progress numeric not null,
  absence smallint not null
) on commit drop;

insert into demo_people
select
  md5('demodeltaker:' || source.display_name)::uuid,
  source.display_name,
  translate(lower(source.display_name), 'øåé ', 'oae.') || '@nivaa.invalid',
  source.club_name,
  source.birth_year,
  case source.gender when 'K' then 'Kvinne' else 'Mann' end,
  (array[
    'b1010000-0000-0000-0000-000000000007',
    'b1010000-0000-0000-0000-000000000005',
    'b1010000-0000-0000-0000-000000000006',
    'b1010000-0000-0000-0000-000000000010',
    'b1010000-0000-0000-0000-000000000011',
    'b1010000-0000-0000-0000-000000000001',
    'b1010000-0000-0000-0000-000000000009',
    'b1010000-0000-0000-0000-000000000003',
    'b1010000-0000-0000-0000-000000000002',
    'b1010000-0000-0000-0000-000000000004',
    'b1010000-0000-0000-0000-000000000008',
    'b1020000-0000-0000-0000-000000000001'
  ]::uuid[])[source.run],
  source.progress,
  source.absence
from (values
  ('Aurora Ulriksen', 'Selje GK', 1980, 'K', 1, 1.0, 0),
  ('Isak Helland', 'Molde GK', 1981, 'M', 1, 0.75, 0),
  ('Morten Antonsen', 'Ålesund GK', 1976, 'M', 1, 0.46, 0),
  ('Hanna Tveit', 'Sunnmøre GK', 1986, 'K', 1, 0.89, 0),
  ('Vegard Haugen', 'Stranda GK', 1982, 'M', 1, 1.0, 2),
  ('Helene Jensen', 'Stryn GK', 1990, 'K', 1, 0.79, 0),
  ('Benedicte Olsen', 'Giske GK', 1990, 'K', 1, 0.44, 0),
  ('Synne Østby', 'Bjorli GK', 2006, 'K', 1, 1.0, 0),
  ('Sindre Gundersen', 'Volda GK', 1978, 'M', 1, 0.65, 0),
  ('Tonje Thorsen', 'Molde GK', 1976, 'K', 1, 1.0, 0),
  ('Nikolai Ødegård', 'Ålesund GK', 1974, 'M', 1, 1.0, 0),
  ('Vilde Vold', 'Sunnmøre GK', 1991, 'K', 1, 0.23, 0),
  ('Jørgen Dalen', 'Stryn GK', 2005, 'M', 1, 0.84, 0),
  ('Svein Gundersen', 'Molde GK', 1979, 'M', 1, 1.0, 2),
  ('Harald Halvorsen', 'Ålesund GK', 2008, 'M', 1, 1.0, 0),
  ('Heidi Berge', 'Stranda GK', 1989, 'K', 1, 1.0, 1),
  ('Hedda Kristiansen', 'Giske GK', 1972, 'K', 1, 1.0, 1),
  ('Heidi Kristiansen', 'Vanylven GK', 1989, 'K', 1, 0.74, 0),
  ('Morten Bakken', 'Stranda GK', 1977, 'M', 1, 1.0, 2),
  ('Åsmund Berge', 'Ålesund GK', 2001, 'M', 1, 1.0, 0),
  ('Jørgen Ødegård', 'Kvinnherad GK', 1977, 'M', 2, 1.0, 0),
  ('Sander Olsen', 'Herdla GK', 2005, 'M', 2, 1.0, 0),
  ('Harald Gundersen', 'Fana GK', 1990, 'M', 2, 0.18, 0),
  ('Kristin Ulriksen', 'Hardanger GK', 2008, 'K', 2, 1.0, 0),
  ('Vegard Lund', 'Vildmarken GK', 2006, 'M', 2, 0.78, 0),
  ('Eirik Tveit', 'Fana GK', 1993, 'M', 2, 0.66, 0),
  ('Cecilie Fossum', 'Hardanger GK', 2002, 'K', 2, 1.0, 0),
  ('Tor Eriksen', 'Vildmarken GK', 1991, 'M', 2, 1.0, 0),
  ('Frida Sandvik', 'Herdla GK', 1983, 'K', 2, 0.77, 0),
  ('Geir Jensen', 'Bjørnefjorden GK', 1984, 'M', 2, 1.0, 0),
  ('Mathias Haugen', 'Herdla GK', 1996, 'M', 2, 0.32, 0),
  ('Mathias Olsen', 'Voss GK', 1975, 'M', 2, 0.86, 0),
  ('Olav Berge', 'Tysnes Golf', 2005, 'M', 2, 1.0, 0),
  ('Kristin Aune', 'Meland GK', 2007, 'K', 2, 1.0, 0),
  ('Sigurd Vold', 'Haugaland GK', 1983, 'M', 2, 1.0, 0),
  ('Inger Sandvik', 'Meland GK', 1993, 'K', 2, 1.0, 0),
  ('Maren Hauge', 'Sotra GK', 2006, 'K', 2, 0.6, 0),
  ('Maiken Knutsen', 'Meland GK', 1992, 'K', 2, 1.0, 0),
  ('Lene Hauge', 'Voss GK', 2008, 'K', 3, 0.15, 2),
  ('Stian Hauge', 'Bjørnefjorden GK', 2004, 'M', 3, 1.0, 0),
  ('Sigurd Ulriksen', 'Kvinnherad GK', 1986, 'M', 3, 1.0, 0),
  ('Knut Ulriksen', 'Fana GK', 1977, 'M', 3, 1.0, 0),
  ('Tiril Paulsen', 'Hardanger GK', 2006, 'K', 3, 1.0, 0),
  ('Sigurd Knutsen', 'Sotra GK', 1994, 'M', 3, 0.8, 0),
  ('Petter Halvorsen', 'Bergen GK', 2001, 'M', 3, 0.49, 0),
  ('Kristin Solheim', 'Stord GK', 2004, 'K', 3, 0.67, 1),
  ('Even Gundersen', 'Vildmarken GK', 2007, 'M', 3, 1.0, 0),
  ('Tone Henriksen', 'Odda GK', 2002, 'K', 3, 0.88, 0),
  ('Jørgen Ulriksen', 'Tysnes Golf', 2007, 'M', 3, 0.31, 0),
  ('Olav Thorsen', 'Sotra GK', 1981, 'M', 3, 0.87, 0),
  ('Andrea Halvorsen', 'Hardanger GK', 1974, 'K', 3, 1.0, 0),
  ('Mats Fossum', 'Voss GK', 2008, 'M', 3, 0.36, 0),
  ('Thomas Pedersen', 'Tysnes Golf', 1977, 'M', 3, 1.0, 1),
  ('Christian Hovland', 'Fana GK', 2005, 'M', 3, 1.0, 0),
  ('Tuva Rasmussen', 'Voss GK', 2005, 'K', 3, 1.0, 0),
  ('Isak Aune', 'Vildmarken GK', 2006, 'M', 3, 0.69, 0),
  ('Cecilie Andersen', 'Fana GK', 1984, 'K', 3, 0.17, 0),
  ('Stian Karlsen', 'Sauda GK', 1981, 'M', 3, 1.0, 0),
  ('Sander Knutsen', 'Hof GK', 1981, 'M', 4, 0.15, 1),
  ('Bjørn Solheim', 'Borre GK', 1983, 'M', 4, 0.21, 0),
  ('Harald Nygård', 'Hof GK', 1994, 'M', 4, 1.0, 0),
  ('Emilie Brekke', 'Sande GK', 1979, 'K', 4, 1.0, 0),
  ('Henning Eriksen', 'Sande GK', 2004, 'M', 4, 0.85, 0),
  ('Mathias Helland', 'Drøbak GK', 2008, 'M', 4, 1.0, 0),
  ('Even Larsen', 'Borre GK', 2001, 'M', 4, 0.81, 0),
  ('Maren Haugen', 'Tønsberg GK', 1984, 'K', 4, 0.27, 1),
  ('Bjørn Brekke', 'Hof GK', 2003, 'M', 4, 0.67, 0),
  ('Maiken Berge', 'Hof GK', 1981, 'K', 4, 1.0, 1),
  ('Elise Evensen', 'Sande GK', 1991, 'K', 4, 0.28, 2),
  ('Isak Hansen', 'Solum GK', 1973, 'M', 4, 0.32, 0),
  ('Maiken Antonsen', 'Eiker GK', 1994, 'K', 4, 0.64, 1),
  ('Hans Antonsen', 'Solum GK', 1998, 'M', 4, 1.0, 1),
  ('Tobias Kristiansen', 'Ekholtbruket GK', 1974, 'M', 4, 1.0, 0),
  ('Simen Knutsen', 'Eiker GK', 1993, 'M', 4, 1.0, 0),
  ('Vegard Hansen', 'Borre GK', 1977, 'M', 4, 1.0, 0),
  ('Cecilie Haugen', 'Sande GK', 1988, 'K', 4, 0.79, 0),
  ('Synne Jensen', 'Hof GK', 1980, 'K', 4, 1.0, 0),
  ('Kjetil Eriksen', 'Drammen GK', 1978, 'M', 4, 1.0, 0),
  ('Tiril Solheim', 'Eiker GK', 1993, 'K', 5, 1.0, 2),
  ('Geir Aune', 'Kjekstad GK', 1992, 'M', 5, 0.81, 0),
  ('Åse Wold', 'Drøbak GK', 1990, 'K', 5, 0.6, 0),
  ('Kasper Johansen', 'Sande GK', 1999, 'M', 5, 1.0, 0),
  ('Jørgen Nygård', 'Kjekstad GK', 2000, 'M', 5, 1.0, 1),
  ('Olav Olsen', 'Kjekstad GK', 1995, 'M', 5, 0.46, 1),
  ('Odd Hovland', 'Ballerud GK', 1987, 'M', 5, 1.0, 2),
  ('Karoline Helland', 'Holtsmark GK', 2008, 'K', 5, 1.0, 0),
  ('Christian Thorsen', 'Asker GK', 1979, 'M', 5, 0.6, 2),
  ('Kasper Andersen', 'Asker GK', 1986, 'M', 5, 0.39, 0),
  ('Sindre Andersen', 'Kjekstad GK', 1985, 'M', 5, 1.0, 1),
  ('Frida Gundersen', 'Drammen GK', 1983, 'K', 5, 0.7, 0),
  ('Tobias Pedersen', 'Sande GK', 1984, 'M', 5, 1.0, 0),
  ('Ragnhild Paulsen', 'Kjekstad GK', 1983, 'K', 5, 0.74, 1),
  ('Karoline Hauge', 'Sande GK', 1999, 'K', 5, 1.0, 0),
  ('Tuva Jensen', 'Kjekstad GK', 2004, 'K', 5, 0.43, 1),
  ('Christian Knutsen', 'Oustøen Country Club', 1991, 'M', 5, 1.0, 0),
  ('Lasse Eriksen', 'Drøbak GK', 2007, 'M', 5, 0.82, 0),
  ('Hedda Ulriksen', 'Gjersjøen GK', 1992, 'K', 5, 0.74, 0),
  ('Tonje Henriksen', 'Kjekstad GK', 1996, 'K', 5, 1.0, 0),
  ('Jørgen Halvorsen', 'Vrådal GK', 2004, 'M', 6, 0.2, 2),
  ('Sara Jacobsen', 'Kristiansand GK', 1985, 'K', 6, 0.38, 0),
  ('Elise Haugen', 'Arendal og Omegn GK', 1990, 'K', 6, 0.19, 0),
  ('Karoline Thorsen', 'Utsikten GK', 1973, 'K', 6, 0.32, 0),
  ('Knut Brekke', 'Grimstad GK', 1978, 'M', 6, 0.84, 0),
  ('Sigurd Hovland', 'Grimstad GK', 1975, 'M', 6, 1.0, 0),
  ('Ingvild Rasmussen', 'Grimstad GK', 1994, 'K', 6, 0.63, 0),
  ('Svein Larsen', 'Grimstad GK', 1995, 'M', 6, 0.82, 0),
  ('Leif Aune', 'Setesdal GK', 2006, 'M', 6, 1.0, 0),
  ('Mari Hovland', 'Kristiansand GK', 2007, 'K', 6, 0.75, 1),
  ('Kasper Gundersen', 'Arendal og Omegn GK', 1988, 'M', 6, 1.0, 0),
  ('Åse Larsen', 'Setesdal GK', 2005, 'K', 6, 1.0, 0),
  ('Espen Olsen', 'Bjaavann GK', 1977, 'M', 6, 0.44, 0),
  ('Stine Karlsen', 'Arendal og Omegn GK', 1979, 'K', 6, 0.73, 0),
  ('Åsmund Lund', 'Kristiansand GK', 1984, 'M', 6, 1.0, 0),
  ('Helene Halvorsen', 'Grimstad GK', 1987, 'K', 6, 0.32, 2),
  ('Stian Haugen', 'Setesdal GK', 1990, 'M', 6, 1.0, 1),
  ('Kasper Halvorsen', 'Setesdal GK', 2008, 'M', 6, 1.0, 1),
  ('Andrea Karlsen', 'Grimstad GK', 2008, 'K', 6, 0.79, 0),
  ('Kjetil Gundersen', 'Hauger GK', 1979, 'M', 7, 1.0, 1),
  ('Erlend Sunde', 'Grønmo GK', 1974, 'M', 7, 0.82, 0),
  ('Sigurd Dalen', 'Groruddalen GK', 1989, 'M', 7, 0.73, 0),
  ('Lene Dahl', 'Krokhol GK', 1998, 'K', 7, 0.37, 1),
  ('Petter Sandvik', 'Groruddalen GK', 2000, 'M', 7, 1.0, 1),
  ('Jens Sandvik', 'Lillestrøm GK', 1999, 'M', 7, 0.62, 0),
  ('Christian Bjerke', 'Krokhol GK', 1994, 'M', 7, 1.0, 0),
  ('Svein Halvorsen', 'Grini GK', 1985, 'M', 7, 0.87, 0),
  ('Siri Vold', 'Losby GK', 1972, 'K', 7, 0.8, 0),
  ('Lene Aune', 'Krokhol GK', 2008, 'K', 7, 1.0, 0),
  ('Pål Paulsen', 'Groruddalen GK', 1998, 'M', 7, 1.0, 0),
  ('Siri Bakken', 'Hauger GK', 1972, 'K', 7, 0.33, 0),
  ('Vegard Karlsen', 'Lillestrøm GK', 1980, 'M', 7, 0.19, 0),
  ('Per Johansen', 'Groruddalen GK', 1975, 'M', 7, 1.0, 2),
  ('Silje Nygård', 'Losby GK', 1981, 'K', 7, 0.18, 1),
  ('Vilde Dalen', 'Hauger GK', 2000, 'K', 7, 0.79, 0),
  ('Jon Pedersen', 'Oppegård GK', 1991, 'M', 7, 0.88, 0),
  ('Synne Andersen', 'Gjerdrum GK', 1976, 'K', 7, 0.19, 0),
  ('Lise Vold', 'Hauger GK', 1996, 'K', 7, 1.0, 0),
  ('Morten Myhre', 'Losby GK', 1978, 'M', 7, 0.89, 0),
  ('Magnus Sørensen', 'Onsøy GK', 1997, 'M', 8, 0.85, 2),
  ('Marte Brekke', 'Huseby og Hankø GK', 1995, 'K', 8, 0.27, 0),
  ('Ingvild Bjerke', 'Veierland GK', 1972, 'K', 8, 1.0, 0),
  ('Øystein Ruud', 'Skjeberg GK', 2006, 'M', 8, 0.33, 0),
  ('Tor Rasmussen', 'Øya Golfpark', 1991, 'M', 8, 0.69, 0),
  ('Mari Tveit', 'Vestfold GK', 2003, 'K', 8, 1.0, 1),
  ('Linn Rasmussen', 'Onsøy GK', 2002, 'K', 8, 0.45, 1),
  ('Øystein Ødegård', 'Veierland GK', 1983, 'M', 8, 1.0, 0),
  ('Silje Helland', 'Onsøy GK', 1989, 'K', 8, 1.0, 0),
  ('Kristin Nygård', 'Onsøy GK', 1978, 'K', 8, 0.88, 0),
  ('Svein Berge', 'Vestfold GK', 2004, 'M', 8, 1.0, 0),
  ('Leif Karlsen', 'Huseby og Hankø GK', 1983, 'M', 8, 1.0, 0),
  ('Øystein Rasmussen', 'Moss og Rygge GK', 2004, 'M', 8, 1.0, 2),
  ('Joakim Jacobsen', 'Onsøy GK', 2004, 'M', 8, 1.0, 2),
  ('Sara Kristiansen', 'Moss og Rygge GK', 2002, 'K', 8, 1.0, 0),
  ('Maren Hansen', 'Ekholtbruket GK', 1982, 'K', 8, 0.75, 2),
  ('Maren Bakken', 'Husøy GK', 1980, 'K', 8, 0.84, 0),
  ('Morten Thorsen', 'Onsøy GK', 2001, 'M', 8, 1.0, 0),
  ('Tuva Knutsen', 'Huseby og Hankø GK', 2002, 'K', 8, 0.8, 0),
  ('Isak Henriksen', 'Oustøen Country Club', 1981, 'M', 9, 1.0, 2),
  ('Erlend Rasmussen', 'Haga GK', 1984, 'M', 9, 0.27, 1),
  ('Thomas Hansen', 'Losby GK', 1973, 'M', 9, 1.0, 0),
  ('Ivar Henriksen', 'Hauger GK', 1990, 'M', 9, 0.83, 0),
  ('Tuva Larsen', 'Nordhaug GK', 1977, 'K', 9, 0.77, 0),
  ('Heidi Bjerke', 'Haga GK', 1990, 'K', 9, 0.27, 0),
  ('Astrid Myhre', 'Grini GK', 1983, 'K', 9, 0.21, 1),
  ('Maria Eriksen', 'Nordhaug GK', 2000, 'K', 9, 0.79, 0),
  ('Geir Halvorsen', 'Asker GK', 2001, 'M', 9, 1.0, 0),
  ('Karoline Gundersen', 'Ballerud GK', 1996, 'K', 9, 1.0, 1),
  ('Jørgen Lund', 'Haga GK', 2008, 'M', 9, 0.18, 0),
  ('Hedda Karlsen', 'Bærum GK', 2000, 'K', 9, 1.0, 0),
  ('Katrine Berge', 'Oslo GK', 1974, 'K', 9, 1.0, 0),
  ('Solveig Sunde', 'Oustøen Country Club', 1984, 'K', 9, 1.0, 2),
  ('Magnus Lien', 'Groruddalen GK', 1983, 'M', 9, 1.0, 1),
  ('Nikolai Ruud', 'Nordhaug GK', 1987, 'M', 9, 0.22, 0),
  ('Tobias Jacobsen', 'Oslo GK', 1986, 'M', 9, 0.19, 0),
  ('Ivar Ulriksen', 'Oslo GK', 1992, 'M', 9, 1.0, 0),
  ('Tonje Myhre', 'Grini GK', 1995, 'K', 9, 1.0, 0),
  ('Thomas Larsen', 'Karmøy GK', 2004, 'M', 10, 0.61, 1),
  ('Julie Aune', 'Randaberg GK', 1972, 'K', 10, 0.24, 0),
  ('Kjetil Hansen', 'Karmøy GK', 2005, 'M', 10, 0.83, 0),
  ('Olav Henriksen', 'Stavanger GK', 1975, 'M', 10, 0.31, 2),
  ('Ingvild Ulriksen', 'Sandnes GK', 2002, 'K', 10, 1.0, 0),
  ('Andrea Brekke', 'Haugaland GK', 1974, 'K', 10, 0.71, 0),
  ('Vetle Larsen', 'Haugesund GK', 1983, 'M', 10, 1.0, 0),
  ('Marte Berge', 'Sandnes GK', 1982, 'K', 10, 0.6, 0),
  ('Solveig Fossum', 'Stavanger GK', 1999, 'K', 10, 0.7, 0),
  ('Terje Wold', 'Jæren GK', 1999, 'M', 10, 1.0, 2),
  ('Rikke Thorsen', 'Randaberg GK', 1976, 'K', 10, 0.79, 0),
  ('Petter Larsen', 'Nordvegen GK', 1995, 'M', 10, 1.0, 0),
  ('Harald Bakken', 'Sandnes GK', 1984, 'M', 10, 1.0, 0),
  ('Kjetil Bakken', 'Randaberg GK', 1986, 'M', 10, 1.0, 2),
  ('Tiril Eriksen', 'Haugaland GK', 1972, 'K', 10, 0.78, 0),
  ('Jens Pedersen', 'Haugesund GK', 2008, 'M', 10, 0.23, 0),
  ('Tiril Haugen', 'Sandnes GK', 2006, 'K', 10, 1.0, 0),
  ('Silje Sandvik', 'Karmøy GK', 1984, 'K', 10, 0.4, 0),
  ('Cecilie Lund', 'Stavanger GK', 1986, 'K', 10, 1.0, 0),
  ('Karoline Sørensen', 'Stjørdal GK', 1980, 'K', 11, 0.68, 0),
  ('Stine Ruud', 'Stiklestad GK', 1994, 'K', 11, 1.0, 0),
  ('Sara Lund', 'Namsos GK', 2001, 'K', 11, 1.0, 0),
  ('Mathias Antonsen', 'Stjørdal GK', 1981, 'M', 11, 0.38, 2),
  ('Helene Paulsen', 'Stiklestad GK', 1972, 'K', 11, 0.8, 0),
  ('Maria Kristiansen', 'Austrått GK', 1976, 'K', 11, 1.0, 0),
  ('Geir Mathisen', 'Trondheim GK', 1986, 'M', 11, 1.0, 0),
  ('Hans Haugen', 'Selbu GK', 1997, 'M', 11, 1.0, 0),
  ('Rune Tangen', 'Byneset GK', 1993, 'M', 11, 0.79, 0),
  ('Kjetil Sandvik', 'Klæbu GK', 1982, 'M', 11, 1.0, 0),
  ('Lars Sørensen', 'Selbu GK', 2003, 'M', 11, 0.35, 0),
  ('Geir Olsen', 'Frosta GK', 1997, 'M', 11, 0.47, 0),
  ('Frida Jensen', 'Oppdal GK', 1981, 'K', 11, 0.34, 0),
  ('Katrine Lund', 'Stjørdal GK', 1985, 'K', 11, 0.84, 0),
  ('Bjørn Halvorsen', 'Selbu GK', 1981, 'M', 11, 0.65, 0),
  ('Heidi Fossum', 'Selbu GK', 1995, 'K', 11, 0.79, 0),
  ('Morten Gundersen', 'Klæbu GK', 1991, 'M', 11, 0.68, 1),
  ('Ragnhild Kristiansen', 'Byneset GK', 1976, 'K', 11, 1.0, 0),
  ('Julie Knutsen', 'Selbu GK', 1975, 'K', 11, 0.5, 1),
  ('Oda Nygård', 'Frosta GK', 1993, 'K', 11, 0.16, 0),
  ('Anne Larsen', 'Norsjø GK', 1982, 'K', 12, 0.82, 0),
  ('Torbjørn Dalen', 'Rauma GK', 2003, 'M', 12, 1.0, 0),
  ('Synne Hauge', 'Meland GK', 1986, 'K', 12, 0.48, 0),
  ('Marte Ruud', 'Sunndal GK', 1981, 'K', 12, 1.0, 2),
  ('Ivar Olsen', 'Eiker GK', 1982, 'M', 12, 0.48, 0),
  ('Olav Eriksen', 'Lærdal GK', 2006, 'M', 12, 1.0, 0),
  ('Tonje Olsen', 'Trondheim GK', 2007, 'K', 12, 0.71, 0),
  ('Terje Thorsen', 'Husøy GK', 1973, 'M', 12, 1.0, 0),
  ('Hedda Hauge', 'Huseby og Hankø GK', 1992, 'K', 12, 1.0, 0),
  ('Lars Lund', 'Bærum GK', 2002, 'M', 12, 0.83, 2),
  ('Rikke Antonsen', 'Tønsberg GK', 2007, 'K', 12, 1.0, 0),
  ('Per Pedersen', 'Ålesund GK', 1999, 'M', 12, 0.33, 0),
  ('Tobias Fossum', 'Soon GK', 1984, 'M', 12, 1.0, 0),
  ('Isak Solheim', 'Frosta GK', 2007, 'M', 12, 1.0, 0),
  ('Knut Østby', 'Nordfjord GK', 1975, 'M', 12, 0.79, 0),
  ('Harald Tveit', 'Miklagard GK', 1974, 'M', 12, 0.67, 1),
  ('Frida Bakken', 'Kongsberg GK', 1995, 'K', 12, 1.0, 2),
  ('Henning Halvorsen', 'Fet GK', 1988, 'M', 12, 0.6, 0),
  ('Synne Karlsen', 'Eiker GK', 1987, 'K', 12, 1.0, 0),
  ('Anders Ødegård', 'Krokhol GK', 1975, 'M', 12, 1.0, 0),
  ('Hans Solheim', 'Sunnfjord GK', 2006, 'M', 12, 1.0, 0),
  ('Pål Hansen', 'Ballerud GK', 1982, 'M', 12, 0.15, 0),
  ('Terje Hansen', 'Lærdal GK', 1993, 'M', 12, 1.0, 0),
  ('Tuva Hovland', 'Tjøme GK', 2008, 'K', 12, 1.0, 0),
  ('Karoline Eriksen', 'Stranda GK', 1992, 'K', 12, 1.0, 0),
  ('Sindre Thorsen', 'Lofoten GK', 1985, 'M', 12, 1.0, 0),
  ('Vetle Fossum', 'Nordhaug GK', 1980, 'M', 12, 1.0, 2),
  ('Mari Østby', 'Oppegård GK', 1982, 'K', 12, 0.39, 0),
  ('Solveig Bjerke', 'Byneset GK', 1987, 'K', 12, 1.0, 0),
  ('Mathias Sandvik', 'Borre GK', 1972, 'M', 12, 0.79, 0),
  ('Kjetil Lien', 'Helgeland GK', 1999, 'M', 12, 0.62, 0),
  ('Anne Rasmussen', 'Stryn GK', 1988, 'K', 12, 1.0, 0)
) as source (
  display_name, club_name, birth_year, gender, run, progress, absence
);

insert into public.profiles (id, display_name, normalized_email, club_name, birth_year, gender)
select id, display_name, email, club_name, birth_year, gender from demo_people
on conflict (id) do nothing;

insert into public.enrollments (course_run_id, profile_id, status)
select course_run_id, id, 'active' from demo_people
on conflict (course_run_id, profile_id) do nothing;

insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
select person.id, 'student', person.course_run_id, 'c0000000-0000-0000-0000-000000000001'
from demo_people as person
where not exists (
  select 1 from public.role_assignments as existing
  where existing.profile_id = person.id
    and existing.course_run_id = person.course_run_id
    and existing.role = 'student'
);

-- Progresjon: de første aktivitetene i løpet, i rekkefølge, etter andelen i
-- «progress».
insert into public.activity_completions (
  enrollment_id, course_run_id, learning_path_id, activity_id,
  source, completed_by, completed_at
)
select
  enrollment.id,
  enrollment.course_run_id,
  step.learning_path_id,
  step.activity_id,
  'system',
  person.id,
  least(
    now() - interval '2 days',
    run.starts_on + step.position * interval '11 days' + interval '18 hours'
  )
from demo_people as person
join public.enrollments as enrollment
  on enrollment.profile_id = person.id
  and enrollment.course_run_id = person.course_run_id
join public.course_runs as run on run.id = enrollment.course_run_id
join (
  select
    path.course_run_id,
    activity.learning_path_id,
    activity.id as activity_id,
    row_number() over (
      partition by path.course_run_id
      order by coalesce(module.sort_order, 0), activity.sort_order, activity.id
    ) as position,
    count(*) over (partition by path.course_run_id) as total
  from public.activities as activity
  join public.learning_paths as path
    on path.id = activity.learning_path_id and path.status = 'published'
  left join public.modules as module on module.id = activity.module_id
) as step on step.course_run_id = enrollment.course_run_id
where step.position <= round(person.progress * step.total)
  and not exists (
    select 1 from public.activity_completions as existing
    where existing.enrollment_id = enrollment.id
      and existing.activity_id = step.activity_id
  );

-- Oppmøte på gjennomførte, obligatoriske samlinger. absence 1 = halvt fravær
-- på siste samling, 2 = borte fra siste samling.
insert into public.attendance_records (
  enrollment_id, course_run_id, session_id, planned_minutes, present_minutes,
  reason, recorded_by, recorded_at, updated_at
)
select
  enrollment.id,
  enrollment.course_run_id,
  session.id,
  session.planned,
  case
    when session.is_last and person.absence = 2 then 0
    when session.is_last and person.absence = 1 then session.planned / 2
    else session.planned
  end,
  'Fiktivt oppmøte for demonstrasjon',
  'c0000000-0000-0000-0000-000000000004',
  session.ends_at + interval '1 day',
  session.ends_at + interval '1 day'
from demo_people as person
join public.enrollments as enrollment
  on enrollment.profile_id = person.id
  and enrollment.course_run_id = person.course_run_id
join (
  select
    id,
    course_run_id,
    ends_at,
    case
      when ends_at::date = starts_at::date
        then (extract(epoch from ends_at - starts_at) / 60)::integer
      else (ends_at::date - starts_at::date + 1) * 420
    end as planned,
    sort_order = max(sort_order) over (partition by course_run_id) as is_last
  from public.course_sessions
  where session_type = 'regular' and ends_at < now()
) as session on session.course_run_id = enrollment.course_run_id
where not exists (
  select 1 from public.attendance_records as existing
  where existing.enrollment_id = enrollment.id
    and existing.session_id = session.id
);

commit;
