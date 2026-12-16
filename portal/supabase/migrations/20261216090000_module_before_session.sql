-- Læringsløpet ordnes etter samlingene: et tema kan merkes med hvilken
-- samling det skal være lest før (1 = første ordinære samling i kurset).
-- Null betyr at temaet kan tas når som helst. Nummeret, ikke samlingens id,
-- fordi samme løp brukes av flere kurs med hver sine samlingsdatoer.

alter table public.modules
  add column before_session_number smallint
    constraint modules_before_session_number_positive
    check (before_session_number is null or before_session_number > 0);

comment on column public.modules.before_session_number is
  'Temaet skal være lest før denne samlingen (1 = første). Null = når som helst.';
