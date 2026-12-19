-- Personlige lenker for å lage eget passord.
--
-- Utdanningsansvarlig oppretter en bruker og får en lenke som deles med
-- personen (på e-post fra portalen, eller kopiert). Lenken kan brukes én gang,
-- varer en begrenset tid, og lar personen velge sitt eget passord. Portalen
-- lagrer bare en hash av lenkens kode, aldri koden selv.
--
-- Tabellen leses og skrives bare av serveren med tjenestenøkkelen: RLS er på
-- uten policyer, og ingen rettigheter er gitt til anon eller authenticated.

create table public.login_links (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  constraint login_links_token_hash_unique unique (token_hash),
  constraint login_links_expiry_after_creation check (expires_at > created_at)
);

create index login_links_profile_id_idx on public.login_links (profile_id);
create index login_links_user_id_idx on public.login_links (user_id);
create index login_links_created_by_idx on public.login_links (created_by);

alter table public.login_links enable row level security;

revoke all on table public.login_links from public;
revoke all on table public.login_links from anon;
revoke all on table public.login_links from authenticated;
grant select, insert, update, delete on table public.login_links to service_role;
