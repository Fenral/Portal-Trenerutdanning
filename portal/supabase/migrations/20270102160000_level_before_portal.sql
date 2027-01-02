-- De som fullførte Trener 1 eller 2 før portalen fantes, har ikke diplom her.
-- Administrator registrerer høyeste fullførte nivå på personen, og da varsles
-- det ikke lenger om manglende diplom (Sivert 02.01.2027). Null betyr at
-- ingenting er registrert. Bare portalens egne adminhandlinger skriver feltet.
alter table public.profiles
  add column level_before_portal smallint
    constraint profiles_level_before_portal_valid
    check (level_before_portal in (1, 2));
