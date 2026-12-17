-- Attestanter for praksisøkter (SIV-03/SIV-04) og tre herdinger av
-- anonymiseringen (SIK-02/SIK-03).
--
-- Attestanter er tredjeparter som ikke er brukere i portalen. Vi lagrer navn,
-- mobil og e-post på vegne av studenten, uten underskrift. Det gjør dem til
-- tredjeparts-PII: de må ligge i egen tabell med egen RLS, skrubbes ved
-- anonymisering gjennom hele merge-kjeden, og aldri følge med i e-post eller
-- eksport.

create table public.practice_attestors (
  id uuid primary key default gen_random_uuid(),
  practice_entry_id uuid not null
    references public.practice_entries(id) on delete cascade,
  enrollment_id uuid not null,
  course_run_id uuid not null,
  full_name text not null
    constraint practice_attestors_name_length
    check (char_length(btrim(full_name)) between 2 and 120),
  -- Normalisert i appen (mellomrom/bindestrek strippet) før innsetting.
  mobile text not null
    constraint practice_attestors_mobile_format
    check (mobile ~ '^\+?[0-9]{8,15}$'),
  email text not null
    constraint practice_attestors_email_format
    check (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
           and char_length(email) <= 254),
  -- Settes av databasen, ikke av appen: studenten har ikke lesetilgang til
  -- user_accounts, og en klientoppgitt created_by ville uansett vært et
  -- spoofingsmål. RLS krever at verdien er innsetterens egen profil.
  created_by uuid not null default private.current_profile_id()
    references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint practice_attestors_enrollment_course_fk
    foreign key (enrollment_id, course_run_id)
    references public.enrollments(id, course_run_id)
    on delete restrict,
  -- Samme person skal ikke kunne føres to ganger på samme økt.
  constraint practice_attestors_unique_per_entry
    unique (practice_entry_id, email)
);

create index practice_attestors_entry_idx
  on public.practice_attestors (practice_entry_id);

create index practice_attestors_enrollment_idx
  on public.practice_attestors (enrollment_id);

alter table public.practice_attestors enable row level security;
alter table public.practice_attestors force row level security;

-- Standardgrantene i Supabase gir anon og authenticated alle rettigheter, og
-- lar RLS gjøre hele jobben. For tredjeparts-PII vil vi ha begge lag: anon får
-- ingenting, og attestanter kan legges til og fjernes — ikke endres i stillhet.
revoke all on table public.practice_attestors from anon, authenticated;
grant select, insert, delete on table public.practice_attestors to authenticated;

-- Studenten ser og fører sine egne attestanter; kurslærer/kursleder på
-- kursgjennomføringen og administrator kan lese dem ved vurdering.
create policy practice_attestors_self_or_staff_select
on public.practice_attestors
for select
to authenticated
using (
  created_by = (select private.current_profile_id())
  or (select private.is_administrator())
  or private.has_course_role(
    course_run_id,
    array['course_teacher', 'course_lead']::public.portal_role[]
  )
);

-- Kun studenten selv kan føre attestanter, og kun på egen praksisøkt.
create policy practice_attestors_self_insert
on public.practice_attestors
for insert
to authenticated
with check (
  created_by = (select private.current_profile_id())
  and exists (
    select 1
    from public.practice_entries as entry
    join public.enrollments as enrollment
      on enrollment.id = entry.enrollment_id
    where entry.id = practice_attestors.practice_entry_id
      and entry.enrollment_id = practice_attestors.enrollment_id
      and entry.course_run_id = practice_attestors.course_run_id
      and enrollment.profile_id = (select private.current_profile_id())
  )
);

create policy practice_attestors_self_delete
on public.practice_attestors
for delete
to authenticated
using (created_by = (select private.current_profile_id()));

-- ---------------------------------------------------------------------------
-- SIK-01: reell to-personskontroll.
--
-- Før dette valgte den utførende administratoren godkjenneren i et nedtrekk,
-- og godkjenneren autentiserte seg aldri. Én administrator kunne dermed alene
-- fullføre en irreversibel sletting. Nå må godkjenneren skrive en rad fra sin
-- EGEN sesjon: RLS tillater bare innsetting der approver_profile_id er
-- innsetterens egen profil, så raden kan ikke forfalskes av utføreren.
-- ---------------------------------------------------------------------------

create table public.person_anonymization_approvals (
  id uuid primary key default gen_random_uuid(),
  target_profile_id uuid not null
    references public.profiles(id) on delete cascade,
  -- Samme prinsipp: godkjenneren er alltid den som skriver raden.
  approver_profile_id uuid not null default private.current_profile_id()
    references public.profiles(id) on delete restrict,
  case_reference text not null,
  created_at timestamptz not null default now(),
  -- Godkjenningen er ikke evig: en gammel godkjenning skal ikke kunne
  -- gjenbrukes til en sletting ingen lenger husker.
  expires_at timestamptz not null default now() + interval '7 days',
  consumed_at timestamptz,
  constraint person_anonymization_approvals_distinct
    check (target_profile_id <> approver_profile_id)
);

create index person_anonymization_approvals_open_idx
  on public.person_anonymization_approvals (target_profile_id, approver_profile_id)
  where consumed_at is null;

alter table public.person_anonymization_approvals enable row level security;
alter table public.person_anonymization_approvals force row level security;

-- En godkjenning skal aldri kunne endres eller slettes i ettertid: den er
-- beviset på at to personer sto bak en irreversibel handling.
revoke all on table public.person_anonymization_approvals from anon, authenticated;
grant select, insert on table public.person_anonymization_approvals to authenticated;

-- Kjernen i vernet: raden kan kun skrives av godkjenneren selv.
create policy person_anonymization_approvals_self_insert
on public.person_anonymization_approvals
for insert
to authenticated
with check (
  approver_profile_id = (select private.current_profile_id())
  and (select private.is_administrator())
);

create policy person_anonymization_approvals_admin_select
on public.person_anonymization_approvals
for select
to authenticated
using ((select private.is_administrator()));

-- ---------------------------------------------------------------------------
-- SIK-03: saksnummerformat håndhevet av databasen, ikke av appen.
-- Fritekst med personnavn som «saksreferanse» er en vanlig lekkasjevei inn i
-- audit_events.reason, som bevisst ikke skrubbes.
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_type
    join pg_namespace on pg_namespace.oid = pg_type.typnamespace
    where pg_type.typname = 'case_reference'
      and pg_namespace.nspname = 'public'
  ) then
    create domain public.case_reference as text
      constraint case_reference_format
      check (value ~ '^[A-ZÆØÅ]{2,10}-[0-9]{4}-[0-9]{1,6}$');
  end if;
end
$$;

comment on domain public.case_reference is
  'Saksnummer på formen NGF-2026-123. Hindrer at fritekst med personnavn '
  'havner i audit_events.reason ved anonymisering.';

create or replace function public.anonymize_person(
  target_profile_id uuid,
  case_reference text,
  approver_profile_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  profile_record public.profiles%rowtype;
  anonymized_account_ids uuid[];
  chain_profile_ids uuid[];
  chain_emails text[];
  validated_case_reference public.case_reference;
begin
  actor_profile_id := private.current_profile_id();

  if actor_profile_id is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'ANONYMIZE_FORBIDDEN';
  end if;

  if coalesce(char_length(btrim(case_reference)), 0) = 0 then
    raise exception using
      errcode = '22023', message = 'ANONYMIZE_CASE_REFERENCE_REQUIRED';
  end if;

  -- SIK-03: avvisningen kommer fra domenets constraint, ikke fra en if-test.
  begin
    validated_case_reference := btrim(case_reference)::public.case_reference;
  exception when check_violation then
    raise exception using
      errcode = '22023', message = 'ANONYMIZE_CASE_REFERENCE_FORMAT';
  end;

  -- Funn 4d: ingen anonymiserer seg selv.
  if anonymize_person.target_profile_id = actor_profile_id then
    raise exception using
      errcode = '42501', message = 'ANONYMIZE_SELF_FORBIDDEN';
  end if;

  -- Funn 4b: godkjenneren må være forskjellig fra både utfører og mål …
  if approver_profile_id is null
    or approver_profile_id = actor_profile_id
    or approver_profile_id = anonymize_person.target_profile_id then
    raise exception using
      errcode = '22023', message = 'ANONYMIZE_APPROVER_MUST_DIFFER';
  end if;

  -- … ha en aktiv administratorrolle …
  if not exists (
    select 1 from public.role_assignments
    where profile_id = approver_profile_id
      and role = 'administrator'
      and revoked_at is null
  ) then
    raise exception using
      errcode = '22023', message = 'ANONYMIZE_APPROVER_NOT_ADMINISTRATOR';
  end if;

  -- … og ikke selv være et anonymisert skall.
  if exists (
    select 1 from public.profiles
    where id = approver_profile_id
      and normalized_email like '%@anonymisert.invalid'
  ) then
    raise exception using
      errcode = '22023', message = 'ANONYMIZE_APPROVER_ANONYMIZED';
  end if;

  select * into profile_record
  from public.profiles
  where id = anonymize_person.target_profile_id
  for update;

  if not found then
    raise exception using
      errcode = '22023', message = 'ANONYMIZE_PROFILE_NOT_FOUND';
  end if;

  -- Funn 5: et duplikat-skall som selv er slått sammen inn i en annen profil
  -- kan ikke anonymiseres — merge-kjeden traverseres kun oppstrøms, så
  -- enrollments (og dermed kursbevis) og roller mergen flyttet NEDSTRØMS
  -- ligger utenfor kjeden og ville beholdt klartekstnavn og aktive roller.
  -- Sletteforespørselen må rettes mot den overlevende profilen (som dekker
  -- hele kjeden), eller sammenslåingen må reverseres først.
  if exists (
    select 1 from public.person_merges
    where source_profile_id = anonymize_person.target_profile_id
      and reversed_at is null
  ) then
    raise exception using
      errcode = '22023', message = 'ANONYMIZE_MERGED_SOURCE';
  end if;

  -- Funn 4a: privilegerte mål avvises — administrator-/redaktørroller må
  -- revokeres eksplisitt før personen kan anonymiseres.
  if exists (
    select 1 from public.role_assignments
    where profile_id = anonymize_person.target_profile_id
      and role in ('administrator', 'editor')
      and revoked_at is null
  ) then
    raise exception using
      errcode = '42501', message = 'ANONYMIZE_TARGET_PRIVILEGED';
  end if;

  -- SIK-01: godkjenneren må ha skrevet en rad fra sin EGEN sesjon. Uten dette
  -- kunne én administrator alene fullføre en irreversibel sletting ved å velge
  -- en kollega i et nedtrekk.
  if not exists (
    select 1
    from public.person_anonymization_approvals as approval
    where approval.target_profile_id = anonymize_person.target_profile_id
      and approval.approver_profile_id = anonymize_person.approver_profile_id
      and approval.case_reference = validated_case_reference
      and approval.consumed_at is null
      and approval.expires_at > now()
  ) then
    raise exception using
      errcode = '42501', message = 'ANONYMIZE_APPROVAL_MISSING';
  end if;

  -- Funn 3: sletteforespørselen gjelder personen — hele kjeden av profiler som
  -- (transitivt) er slått sammen inn i målet, ikke bare ett hopp.
  with recursive merge_chain as (
    select anonymize_person.target_profile_id as profile_id
    union
    select merge_row.source_profile_id
    from public.person_merges as merge_row
    join merge_chain on merge_chain.profile_id = merge_row.target_profile_id
    where merge_row.reversed_at is null
  )
  select array_agg(profile_id) into chain_profile_ids from merge_chain;

  -- Kjedens e-postadresser (profilrader + merge-snapshots) samles FØR
  -- profilene skrubbes.
  select coalesce(array_agg(distinct candidate.email), '{}'::text[])
  into chain_emails
  from (
    select profiles.normalized_email as email
    from public.profiles
    where profiles.id = any(chain_profile_ids)
    union
    select merge_row.source_snapshot ->> 'normalized_email'
    from public.person_merges as merge_row
    where merge_row.source_profile_id = any(chain_profile_ids)
      and merge_row.reversed_at is null
  ) as candidate
  where candidate.email is not null;

  -- Kontoer som peker på kjeden nå, pluss kontoer en sammenslåing i kjeden
  -- har flyttet (fanget via user_id selv om de senere er flyttet videre).
  select coalesce(array_agg(distinct account_user_id), '{}'::uuid[])
  into anonymized_account_ids
  from (
    select user_id as account_user_id
    from public.user_accounts
    where profile_id = any(chain_profile_ids)
    union
    select (element ->> 'id')::uuid
    from public.person_merges as merge_row
    cross join lateral jsonb_array_elements(merge_row.affected) as element
    where merge_row.source_profile_id = any(chain_profile_ids)
      and merge_row.reversed_at is null
      and element ->> 'table' = 'user_accounts'
  ) as accounts;

  update public.user_accounts
  set
    is_active = false,
    normalized_email = 'anonymisert-' || user_id::text || '@anonymisert.invalid'
  where user_id = any(anonymized_account_ids);

  -- Auth-laget bærer også identifikatorer i klartekst.
  update auth.users
  set
    email = 'anonymisert-' || id::text || '@anonymisert.invalid',
    raw_user_meta_data = '{}'::jsonb,
    phone = null
  where id = any(anonymized_account_ids);

  update auth.identities
  set identity_data = jsonb_build_object(
    'sub', user_id::text,
    'email', 'anonymisert-' || user_id::text || '@anonymisert.invalid'
  )
  where user_id = any(anonymized_account_ids);

  -- Invitasjoner innløst av kjeden, adressert til en e-post i kjeden (også
  -- uinnløste), eller flyttet av en sammenslåing i kjeden.
  update public.invitations
  set normalized_email = 'anonymisert-' || id::text || '@anonymisert.invalid'
  where claimed_by = any(chain_profile_ids)
    or normalized_email = any(chain_emails)
    or id in (
      select (element ->> 'id')::uuid
      from public.person_merges as merge_row
      cross join lateral jsonb_array_elements(merge_row.affected) as element
      where merge_row.source_profile_id = any(chain_profile_ids)
        and merge_row.reversed_at is null
        and element ->> 'table' = 'invitations'
    );

  -- Kursbevis viser navnet i klartekst — også på trukne enrollments som en
  -- sammenslåing lot stå igjen på en kildeprofil i kjeden.
  update public.certificates
  set display_name = 'Anonymisert deltaker'
  where enrollment_id in (
    select enrollment.id
    from public.enrollments as enrollment
    where enrollment.profile_id = any(chain_profile_ids)
  );

  -- SIV-04: attestanter er tredjeparts-PII. De slettes, ikke pseudonymiseres:
  -- vi har ingen grunn til å beholde et skall av en som aldri var bruker.
  delete from public.practice_attestors
  where enrollment_id in (
    select enrollment.id
    from public.enrollments as enrollment
    where enrollment.profile_id = any(chain_profile_ids)
  );

  -- SIK-02: meldinger er fritekst av og om personen. Raden beholdes så tråden
  -- ikke får hull, men innholdet er borte.
  update public.messages
  set body = '[Slettet ved anonymisering]'
  where sender_profile_id = any(chain_profile_ids)
    or recipient_profile_id = any(chain_profile_ids);

  -- SIK-02: status_reason er operatørskrevet fritekst om deltakeren.
  update public.enrollments
  set status_reason = '[Slettet ved anonymisering]'
  where profile_id = any(chain_profile_ids)
    and status_reason is not null;

  -- Sammenslåingssnapshots bærer fullt navn, e-post, telefon og klubb — skrubb
  -- alle snapshots av kjedens profiler, pluss (som før) begge sider av
  -- sammenslåinger målet selv sto i.
  update public.person_merges as merge_row
  set source_snapshot = merge_row.source_snapshot || jsonb_build_object(
    'display_name', 'Anonymisert deltaker',
    'normalized_email',
      'anonymisert-' || (merge_row.source_snapshot ->> 'id')
        || '@anonymisert.invalid',
    'phone', null,
    'club_name', null,
    'birth_year', null
  )
  where merge_row.source_profile_id = any(chain_profile_ids)
    or merge_row.target_profile_id = anonymize_person.target_profile_id;

  -- Funn 4c: alle roller i kjeden revokeres i samme transaksjon, slik at et
  -- anonymisert skall aldri beholder tilganger.
  update public.role_assignments
  set revoked_at = now()
  where profile_id = any(chain_profile_ids)
    and revoked_at is null;

  -- Irreversible plassholdere for hele kjeden; pseudonyme kursaggregater
  -- (enrollments, progresjon, oppmøte) beholdes urørt.
  update public.profiles
  set
    display_name = 'Anonymisert deltaker',
    normalized_email = 'anonymisert-' || id::text || '@anonymisert.invalid',
    phone = null,
    club_name = null,
    birth_year = null,
    updated_at = now()
  where id = any(chain_profile_ids);

  -- Godkjenningen er brukt opp og kan ikke spilles av på nytt.
  -- Alle åpne godkjenninger for personen er brukt opp: når personen først er
  -- anonymisert, skal ingen av dem kunne spilles av på nytt.
  update public.person_anonymization_approvals as approval
  set consumed_at = now()
  where approval.target_profile_id = anonymize_person.target_profile_id
    and approval.case_reference = validated_case_reference
    and approval.consumed_at is null;

  -- Ingen before_data: revisjonssporet skal ikke bevare identifikatorene.
  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, reason, after_data
  )
  values (
    actor_profile_id,
    'person.anonymized',
    'profile',
    anonymize_person.target_profile_id::text,
    validated_case_reference::text,
    jsonb_build_object(
      'approverProfileId', approver_profile_id,
      'chainProfileCount', coalesce(array_length(chain_profile_ids, 1), 1)
    )
  );
end;
$$;

revoke all on function public.anonymize_person(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.anonymize_person(uuid, text, uuid) to authenticated;
