-- LÆR-01: telleren for uleste meldinger var alltid 0.
--
-- Lærerflaten slo opp sin egen profil i user_accounts, men authenticated har
-- ikke lesetilgang der (revokert i core-migrasjonen). Oppslaget feilet stille,
-- profil-id ble null, og countUnreadMessages returnerte 0 uansett hvor mange
-- uleste meldinger læreren hadde. En teller som alltid viser null er verre enn
-- ingen teller: den forteller aktivt at det ikke er noe å gjøre.

create or replace function public.unread_message_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.messages
  where recipient_profile_id = private.current_profile_id()
    and read_at is null;
$$;

revoke all on function public.unread_message_count() from public, anon;
grant execute on function public.unread_message_count() to authenticated;
