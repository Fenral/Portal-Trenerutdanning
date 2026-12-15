-- Hvem er den innloggede? Portalen hadde ingen pålitelig måte å spørre.
--
-- Flatene gjettet: `profiles ... limit 1` (studentskallet, meldingssiden) og
-- `role_assignments ... [0].profile_id` (lærerskallet). Begge er riktige for en
-- ren student fordi RLS da bare eksponerer én rad — men for en administrator
-- eller kurslærer eksponerer RLS MANGE rader, og «den første» er en vilkårlig
-- annen person. Konsekvensen var reell: en administrator på /teacher/inbox
-- leste og markerte meldingstråder under en tilfeldig lærers identitet.
--
-- `private.current_profile_id()` har hele tiden hatt svaret, men ligger i
-- `private` og er ikke kallbar fra klienten. Denne definer-funksjonen
-- eksponerer nøyaktig den ene raden som allerede er synlig for kalleren
-- gjennom `profiles_self_or_course_staff_select` — ingen ny informasjon,
-- bare et entydig svar på «meg».

create function public.current_profile()
returns table (
  profile_id uuid,
  display_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select profile.id, profile.display_name
  from public.profiles as profile
  where profile.id = private.current_profile_id();
$$;

revoke all on function public.current_profile() from public, anon, authenticated;

grant execute on function public.current_profile() to authenticated;
