-- Kontroll av en ny produksjonsdatabase etter innhold.sql og forste-admin.sql.
--
-- Kjøres som rollen postgres FØR portalen tas i bruk (etter første innlogging
-- finnes det revisjonsspor og nye kurs, og da slår persondatakontrollene ut).
-- Skriptet endrer ingenting: kopitesten av læringsløp rulles tilbake.
--
-- Resultatet er én tabell. Alle rader skal ha ok = true. Raden «info» er
-- bare til opplysning. Forventede antall gjelder innhold.sql slik den er
-- generert nå; lag dem på nytt hvis innholdet genereres på nytt.

drop table if exists kontroll_resultat;
create temporary table kontroll_resultat (
  nr serial,
  kontroll text not null,
  forventet text not null,
  faktisk text not null,
  ok boolean
);

do $$
declare
  systemprofil constant uuid := 'c0000000-0000-0000-0000-00000000aaaa';
  -- Tabeller som skal ha innhold. Alle andre tabeller i public skal være tomme.
  innholdstabeller constant text[] := array[
    'profiles', 'user_accounts', 'role_assignments',
    'course_templates', 'course_runs', 'course_sessions', 'media_assets',
    'content_items', 'content_revisions', 'resource_items',
    'resource_revisions', 'learning_paths', 'modules', 'activities',
    'activity_prerequisites', 'question_versions', 'quiz_definitions',
    'quiz_question_links', 'assignment_definitions', 'practice_definitions',
    'practice_requirements', 'course_content_bindings',
    'course_resource_bindings', 'pace_plans', 'pace_milestones',
    'session_program_items'
  ];
  forventet_antall constant jsonb := '{
    "course_templates": 3, "course_runs": 3, "course_sessions": 12,
    "media_assets": 6, "content_items": 3, "content_revisions": 6,
    "resource_items": 4, "resource_revisions": 8, "learning_paths": 3,
    "modules": 17, "activities": 43, "activity_prerequisites": 5,
    "question_versions": 75, "quiz_definitions": 15,
    "quiz_question_links": 75, "assignment_definitions": 7,
    "practice_definitions": 3, "practice_requirements": 26,
    "course_content_bindings": 3, "course_resource_bindings": 4,
    "pace_plans": 1, "pace_milestones": 4, "session_program_items": 13
  }';
  -- Malkurs per nivå: kode, kurs-id, forventede moduler og aktiviteter.
  malkurs constant jsonb := '[
    {"kode": "T1", "kurs": "b1010000-0000-0000-0000-000000000005", "moduler": 4, "aktiviteter": 9},
    {"kode": "T2", "kurs": "b1020000-0000-0000-0000-000000000001", "moduler": 6, "aktiviteter": 23},
    {"kode": "T3", "kurs": "b1030000-0000-0000-0000-000000000001", "moduler": 7, "aktiviteter": 11}
  ]';
  rad record;
  mal jsonb;
  n bigint;
  m bigint;
  tekst text;
  admin_bruker uuid;
  nytt_kurs uuid;
  nytt_lop uuid;
  kilde_lop uuid;
begin
  -- 1. Personer -----------------------------------------------------------
  select count(*) into n from public.profiles where id = systemprofil;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('systemprofilen finnes', '1', n::text, n = 1);

  select count(*) into n
  from public.user_accounts as konto
  where konto.profile_id = systemprofil;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('systemprofilen har ingen innlogging', '0', n::text, n = 0);

  select count(*) into n
  from public.role_assignments
  where profile_id = systemprofil;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('systemprofilen har ingen roller', '0', n::text, n = 0);

  select count(*) into n
  from public.role_assignments
  where role = 'administrator' and revoked_at is null;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('minst én aktiv administrator', '>= 1', n::text, n >= 1);

  select count(*) into n
  from public.profiles as profil
  where profil.id <> systemprofil
    and not exists (
      select 1 from public.role_assignments as rolle
      where rolle.profile_id = profil.id
        and rolle.role = 'administrator' and rolle.revoked_at is null
    );
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('profiler utenom system og administratorer', '0', n::text, n = 0);

  select count(*) into n
  from auth.users as bruker
  where not exists (
    select 1
    from public.user_accounts as konto
    join public.role_assignments as rolle on rolle.profile_id = konto.profile_id
    where konto.user_id = bruker.id
      and rolle.role = 'administrator' and rolle.revoked_at is null
  );
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('auth.users utenom administratorer', '0', n::text, n = 0);

  select count(*) into n
  from auth.identities as identitet
  where not exists (
    select 1 from public.user_accounts as konto
    where konto.user_id = identitet.user_id
  );
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('auth.identities uten konto', '0', n::text, n = 0);

  select count(*) into n from auth.users as bruker
  where (select count(*) from auth.identities as i
         where i.user_id = bruker.id and i.provider = 'email') <> 1;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('auth.users uten nøyaktig én e-postidentitet', '0', n::text, n = 0);

  select count(*) into n
  from public.user_accounts as konto
  where not exists (
    select 1 from public.role_assignments as rolle
    where rolle.profile_id = konto.profile_id
      and rolle.role = 'administrator' and rolle.revoked_at is null
  );
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('user_accounts utenom administratorer', '0', n::text, n = 0);

  select count(*) into n
  from public.role_assignments
  where role <> 'administrator' or granted_by <> systemprofil;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('roller utenom administrator gitt av system', '0', n::text, n = 0);

  -- 2. Persondatatabeller skal være tomme ----------------------------------
  n := 0;
  tekst := '';
  for rad in
    select c.relname as tabell
    from pg_class as c
    where c.relnamespace = 'public'::regnamespace
      and c.relkind = 'r'
      and c.relname <> all (innholdstabeller)
    order by c.relname
  loop
    execute format('select count(*) from public.%I', rad.tabell) into m;
    if m > 0 then
      n := n + 1;
      tekst := tekst || rad.tabell || '=' || m || ' ';
    end if;
  end loop;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('persondatatabeller med rader', 'ingen',
    coalesce(nullif(btrim(tekst), ''), 'ingen'), n = 0);

  -- 3. Personreferanser i innholdet peker bare på systemprofilen -----------
  n := 0;
  tekst := '';
  for rad in
    select c.conrelid::regclass::text as tabell, a.attname as kolonne
    from pg_constraint as c
    join pg_attribute as a
      on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and c.connamespace = 'public'::regnamespace
      and c.confrelid = 'public.profiles'::regclass
      and c.conrelid::regclass::text not in
        ('user_accounts', 'role_assignments')
    order by 1, 2
  loop
    execute format(
      'select count(*) from public.%I where %I is not null and %I <> $1',
      rad.tabell, rad.kolonne, rad.kolonne
    ) into m using systemprofil;
    if m > 0 then
      n := n + 1;
      tekst := tekst || rad.tabell || '.' || rad.kolonne || '=' || m || ' ';
    end if;
  end loop;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('personreferanser utenom systemprofilen', 'ingen',
    coalesce(nullif(btrim(tekst), ''), 'ingen'), n = 0);

  -- 4. Ingen spor av demodomenet -------------------------------------------
  n := 0;
  tekst := '';
  for rad in
    select ns.nspname as skjema, c.relname as tabell
    from pg_class as c
    join pg_namespace as ns on ns.oid = c.relnamespace
    where c.relkind = 'r'
      and (ns.nspname = 'public'
        or (ns.nspname = 'auth' and c.relname in ('users', 'identities')))
    order by 1, 2
  loop
    execute format(
      'select count(*) from %I.%I as t where t::text ilike %L',
      rad.skjema, rad.tabell, '%nivaa' || '.invalid%'
    ) into m;
    if m > 0 then
      n := n + 1;
      tekst := tekst || rad.skjema || '.' || rad.tabell || '=' || m || ' ';
    end if;
  end loop;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('rader som inneholder demodomenet (nivaa + .invalid)', 'ingen',
    coalesce(nullif(btrim(tekst), ''), 'ingen'), n = 0);

  -- 5. Fremmednøkler --------------------------------------------------------
  select count(*) into n
  from pg_constraint
  where contype = 'f' and connamespace = 'public'::regnamespace
    and not convalidated;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('fremmednøkler som ikke er validert', '0', n::text, n = 0);

  -- Uavhengig kontroll: tell rader som peker på noe som ikke finnes.
  n := 0;
  tekst := '';
  for rad in
    select
      c.conname as navn,
      c.conrelid::regclass::text as barn,
      c.confrelid::regclass::text as forelder,
      (select string_agg(format('b.%I is not null', a.attname), ' and ')
       from unnest(c.conkey) as k(attnum)
       join pg_attribute as a
         on a.attrelid = c.conrelid and a.attnum = k.attnum) as utfylt,
      (select string_agg(format('f.%I = b.%I', fa.attname, ba.attname), ' and ')
       from unnest(c.conkey, c.confkey) as k(barn_nr, forelder_nr)
       join pg_attribute as ba
         on ba.attrelid = c.conrelid and ba.attnum = k.barn_nr
       join pg_attribute as fa
         on fa.attrelid = c.confrelid and fa.attnum = k.forelder_nr) as treff
    from pg_constraint as c
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace
    order by 2, 1
  loop
    execute format(
      'select count(*) from %s as b where %s and not exists (select 1 from %s as f where %s)',
      rad.barn, rad.utfylt, rad.forelder, rad.treff
    ) into m;
    if m > 0 then
      n := n + 1;
      tekst := tekst || rad.navn || '=' || m || ' ';
    end if;
  end loop;
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('fremmednøkler med foreldreløse rader', 'ingen',
    coalesce(nullif(btrim(tekst), ''), 'ingen'), n = 0);

  -- 6. Forventet innhold -----------------------------------------------------
  for rad in select key as tabell, value::text::bigint as antall
             from jsonb_each(forventet_antall) order by key
  loop
    execute format('select count(*) from public.%I', rad.tabell) into m;
    insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
    values ('antall rader i ' || rad.tabell, rad.antall::text, m::text,
      m = rad.antall);
  end loop;

  -- 7. Malkursene og kopiering av læringsløp ---------------------------------
  select konto.user_id into admin_bruker
  from public.user_accounts as konto
  join public.role_assignments as rolle on rolle.profile_id = konto.profile_id
  where rolle.role = 'administrator' and rolle.revoked_at is null
    and konto.is_active
  order by konto.linked_at
  limit 1;

  for mal in select value from jsonb_array_elements(malkurs)
  loop
    select count(*) into n
    from public.course_runs as kurs
    join public.course_templates as kursmal on kursmal.id = kurs.template_id
    where kursmal.code = mal ->> 'kode';
    insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
    values (format('%s: antall kurs (bare malkurset)', mal ->> 'kode'),
      '1', n::text, n = 1);

    select count(*), min(lop.id::text)::uuid into n, kilde_lop
    from public.learning_paths as lop
    where lop.course_run_id = (mal ->> 'kurs')::uuid
      and lop.status = 'published';
    insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
    values (format('%s: publisert læringsløp på malkurset', mal ->> 'kode'),
      '1', n::text, n = 1);

    select
      (select count(*) from public.modules where learning_path_id = kilde_lop),
      (select count(*) from public.activities where learning_path_id = kilde_lop)
    into n, m;
    tekst := format('%s moduler, %s aktiviteter', n, m);
    insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
    values (format('%s: moduler og aktiviteter i malen', mal ->> 'kode'),
      format('%s moduler, %s aktiviteter', mal ->> 'moduler', mal ->> 'aktiviteter'),
      tekst,
      n = (mal ->> 'moduler')::bigint and m = (mal ->> 'aktiviteter')::bigint);

    select count(*) into n
    from public.activities as aktivitet
    where aktivitet.learning_path_id = kilde_lop
      and (
        (aktivitet.activity_type in ('quiz', 'knowledge_test') and not exists (
          select 1 from public.quiz_definitions as quiz
          join public.quiz_question_links as lenke
            on lenke.quiz_definition_id = quiz.id
          where quiz.activity_id = aktivitet.id and quiz.is_published))
        or (aktivitet.activity_type = 'assignment' and not exists (
          select 1 from public.assignment_definitions as d
          where d.activity_id = aktivitet.id))
        or (aktivitet.activity_type = 'practice' and not exists (
          select 1 from public.practice_definitions as d
          where d.activity_id = aktivitet.id))
        or (aktivitet.activity_type = 'lesson'
          and aktivitet.content_item_id is null
          and aktivitet.external_url is null)
      );
    insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
    values (format('%s: aktiviteter uten definisjon eller innhold', mal ->> 'kode'),
      '0', n::text, n = 0);

    -- Kopier løpet til et prøvekurs som innlogget administrator, sammenlign
    -- og rull alt tilbake (unntaket under opphever delttransaksjonen).
    tekst := null;
    begin
      if admin_bruker is null then
        raise exception 'ingen administrator med innlogging';
      end if;

      insert into public.course_runs
        (template_id, title, start_year, location_name, starts_on, ends_on)
      select template_id, 'Kontroll · kopitest', 2100, 'Kontroll',
        date '2100-01-01', date '2100-01-02'
      from public.course_runs
      where id = (mal ->> 'kurs')::uuid
      returning id into nytt_kurs;

      perform set_config('request.jwt.claims',
        json_build_object('sub', admin_bruker, 'role', 'authenticated')::text,
        true);
      set local role authenticated;
      nytt_lop := public.copy_learning_path((mal ->> 'kurs')::uuid, nytt_kurs);
      reset role;

      select format(
        'status=%s moduler=%s aktiviteter=%s forkrav=%s quiz=%s spørsmål=%s arbeidskrav=%s praksis=%s praksiskrav=%s innhold=%s ressurser=%s',
        l.status,
        (select count(*) from public.modules where learning_path_id = l.id),
        (select count(*) from public.activities where learning_path_id = l.id),
        (select count(*) from public.activity_prerequisites where learning_path_id = l.id),
        (select count(*) from public.quiz_definitions q
          join public.activities a on a.id = q.activity_id
          where a.learning_path_id = l.id and q.is_published),
        (select count(*) from public.quiz_question_links k
          join public.quiz_definitions q on q.id = k.quiz_definition_id
          join public.activities a on a.id = q.activity_id
          where a.learning_path_id = l.id),
        (select count(*) from public.assignment_definitions d
          join public.activities a on a.id = d.activity_id
          where a.learning_path_id = l.id),
        (select count(*) from public.practice_definitions d
          join public.activities a on a.id = d.activity_id
          where a.learning_path_id = l.id),
        (select count(*) from public.practice_requirements r
          join public.activities a on a.id = r.activity_id
          where a.learning_path_id = l.id),
        (select count(*) from public.course_content_bindings b
          where b.course_run_id = l.course_run_id),
        (select count(*) from public.course_resource_bindings b
          where b.course_run_id = l.course_run_id))
      into tekst
      from public.learning_paths as l
      where l.id in (kilde_lop, nytt_lop)
      -- Kilde og kopi skal gi samme linje.
      group by 1
      having count(*) = 2;

      raise exception using errcode = 'KT001',
        message = coalesce(tekst, 'kopien avviker fra malen');
    exception
      when sqlstate 'KT001' then
        tekst := sqlerrm;
      when others then
        tekst := 'FEIL: ' || sqlerrm;
    end;

    insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
    values (format('%s: copy_learning_path gir lik, publisert kopi', mal ->> 'kode'),
      'status=published og like antall', tekst,
      tekst like 'status=published %');
  end loop;

  -- 8. Til opplysning: mediefiler uten fil i Storage --------------------------
  select count(*), coalesce(string_agg(medie.storage_path, ', ' order by medie.storage_path), '')
  into n, tekst
  from public.media_assets as medie
  where not exists (
    select 1 from storage.objects as objekt
    where objekt.bucket_id = 'learning-resources'
      and objekt.name = medie.storage_path
  );
  insert into kontroll_resultat (kontroll, forventet, faktisk, ok)
  values ('info: mediefiler uten fil i Storage (demo/ gir plassholderfil)',
    '6 plassholdere under demo/', n || ': ' || tekst, null);
end;
$$;

select nr, kontroll, forventet, faktisk,
  case when ok is null then 'info' when ok then 'ok' else 'FEIL' end as resultat
from kontroll_resultat
union all
select null, 'SUM: kontroller som feilet', '0',
  count(*) filter (where ok is false)::text,
  case when count(*) filter (where ok is false) = 0 then 'ok' else 'FEIL' end
from kontroll_resultat
order by nr nulls last;
