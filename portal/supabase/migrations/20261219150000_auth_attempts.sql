-- Grense på innloggingsforsøk.
--
-- Innlogging går via serveren, så Supabase Auth ser Vercels IP-adresse og
-- ikke brukerens. Supabase sin egen grense per IP bremser derfor gjetting
-- dårlig, og kan i verste fall stoppe en hel klasse som logger inn samtidig.
-- Portalen teller derfor forsøk selv, per e-post og per IP (begge hashet).
--
-- Bare serveren (tjenestenøkkelen) kan registrere forsøk. Tabellen har RLS
-- uten policyer og ingen rettigheter for anon eller authenticated.

create table public.auth_attempts (
  id bigint generated always as identity primary key,
  attempt_key text not null,
  attempted_at timestamptz not null default now()
);

create index auth_attempts_key_time_idx
  on public.auth_attempts (attempt_key, attempted_at desc);

alter table public.auth_attempts enable row level security;

revoke all on table public.auth_attempts from public;
revoke all on table public.auth_attempts from anon;
revoke all on table public.auth_attempts from authenticated;
grant select, insert, delete on table public.auth_attempts to service_role;

-- Registrerer ett forsøk og svarer om det er innenfor grensen. Rydder samtidig
-- bort forsøk eldre enn ett døgn, slik at tabellen ikke vokser.
create or replace function public.register_auth_attempt(
  p_key text,
  p_window_seconds integer,
  p_max_attempts integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent integer;
begin
  if p_key is null or length(p_key) = 0 or length(p_key) > 200 then
    raise exception 'invalid attempt key';
  end if;

  delete from public.auth_attempts
  where attempted_at < now() - interval '1 day';

  select count(*) into recent
  from public.auth_attempts
  where attempt_key = p_key
    and attempted_at > now() - make_interval(secs => p_window_seconds);

  if recent >= p_max_attempts then
    return false;
  end if;

  insert into public.auth_attempts (attempt_key) values (p_key);
  return true;
end;
$$;

revoke all on function public.register_auth_attempt(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.register_auth_attempt(text, integer, integer)
  to service_role;
