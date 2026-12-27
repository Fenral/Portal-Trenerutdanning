begin;

select plan(11);

-- Kolonnen finnes, er nullbar og av typen text.
select ok(
  exists(
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'attendance_records'
      and column_name = 'absence_note'
  ),
  'attendance_records has absence_note column'
);
select is(
  (
    select is_nullable
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'attendance_records'
      and column_name = 'absence_note'
  ),
  'YES',
  'absence_note is nullable'
);
select is(
  (
    select data_type
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'attendance_records'
      and column_name = 'absence_note'
  ),
  'text',
  'absence_note is text'
);

-- Sjekk-begrensning på maks 200 tegn.
select ok(
  (
    select pg_get_constraintdef(oid) like '%200%'
    from pg_constraint
    where conname = 'attendance_records_absence_note_length'
      and conrelid = 'public.attendance_records'::regclass
  ),
  'absence_note length check caps the note at 200 characters'
);

-- record_attendance tar notatet som valgfri sjette parameter; gammel
-- signatur er fjernet slik at revoke/grant-flatene forblir entydige.
select ok(
  to_regprocedure(
    'public.record_attendance(uuid,uuid,integer,integer,text,text,text)'
  ) is not null,
  'record_attendance accepts an optional absence note'
);
select ok(
  to_regprocedure(
    'public.record_attendance(uuid,uuid,integer,integer,text)'
  ) is null,
  'old record_attendance signature is dropped'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.record_attendance(uuid,uuid,integer,integer,text,text,text)',
    'EXECUTE'
  ),
  'anonymous caller cannot record attendance'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.record_attendance(uuid,uuid,integer,integer,text,text,text)',
    'EXECUTE'
  ),
  'authenticated caller can record attendance'
);

-- Eksisterende RLS dekker den nye kolonnen: RLS er på, lese-policyen
-- finnes fortsatt, og skriving går kun via RPC (ingen tabellrettigheter).
select ok(
  (
    select relrowsecurity
    from pg_class
    where oid = 'public.attendance_records'::regclass
  ),
  'row level security is enabled on attendance_records'
);
select ok(
  exists(
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'attendance_records'
      and policyname = 'attendance_records_self_or_staff_select'
  ),
  'self-or-staff select policy still guards attendance_records'
);
select ok(
  not has_table_privilege(
    'authenticated',
    'public.attendance_records',
    'INSERT, UPDATE'
  ),
  'authenticated has no direct write access to attendance_records'
);

select * from finish();

rollback;
