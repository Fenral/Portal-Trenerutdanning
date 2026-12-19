-- Innhold for en ny, tom produksjonsdatabase: kursmaler, ett malkurs per
-- nivå med publisert læringsløp, og én systemprofil. Ingen personer.
--
-- GENERERT FIL – ikke rediger for hånd. Laget av generer-innhold.py fra den
-- lokale demodatabasen (supabase db reset = migrasjoner + seed.sql, deretter
-- filene i supabase/demo/ i rekkefølgen fra scripts/lokal-db.ps1):
--
--   python3 supabase/production/generer-innhold.py > supabase/production/innhold.sql
--
-- Hver referanse til en person (created_by, published_by, bound_by,
-- uploaded_by) er byttet til systemprofilen c0000000-0000-0000-0000-00000000aaaa.
--
-- Kjøres som rollen postgres på en database der alle migrasjonene er kjørt og
-- seed.sql IKKE er kjørt. Trygg å kjøre flere ganger: rader som finnes fra før
-- blir stående urørt (on conflict do nothing), og moduler/aktiviteter legges
-- bare inn mens læringsløpet fortsatt er kladd.

begin;

-- Systemprofilen eier malinnholdet. Den har ingen innlogging og ingen roller.
insert into public.profiles (id, display_name, normalized_email)
values ('c0000000-0000-0000-0000-00000000aaaa', 'Trenerutdanning (system)', 'system@trenerutdanning.invalid')
on conflict do nothing;

-- course_templates: 3 rader
insert into public.course_templates (id, code, title, level, created_at)
select
  v.id::uuid,
  v.code::text,
  v.title::text,
  v.level::smallint,
  v.created_at::timestamp with time zone
from (values
  ('a1000000-0000-0000-0000-000000000001', 'T1', 'Trener 1', '1', '2026-12-19 02:00:28.72375+00'),
  ('a1000000-0000-0000-0000-000000000002', 'T2', 'Trener 2', '2', '2026-12-19 02:00:28.72375+00'),
  ('a1000000-0000-0000-0000-000000000003', 'T3', 'Trener 3', '3', '2026-12-19 02:00:28.72375+00')
) as v (id, code, title, level, created_at)
on conflict do nothing;

-- course_runs: 3 rader
insert into public.course_runs (id, template_id, title, start_year, location_name, starts_on, ends_on, status, created_at)
select
  v.id::uuid,
  v.template_id::uuid,
  v.title::text,
  v.start_year::smallint,
  v.location_name::text,
  v.starts_on::date,
  v.ends_on::date,
  v.status::text,
  v.created_at::timestamp with time zone
from (values
  ('b1010000-0000-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000001', 'Trener 1 · mal', '2026', 'Malkurs', '2026-04-24', '2026-09-13', 'active', '2026-12-19 02:00:28.72375+00'),
  ('b1020000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', 'Trener 2 · mal', '2026', 'Elverum', '2026-03-20', '2026-09-18', 'active', '2026-12-19 02:00:28.72375+00'),
  ('b1030000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000003', 'Trener 3 · mal', '2026', null, '2026-02-15', '2027-03-21', 'active', '2026-12-19 02:00:28.72375+00')
) as v (id, template_id, title, start_year, location_name, starts_on, ends_on, status, created_at)
on conflict do nothing;

-- course_sessions: 12 rader
insert into public.course_sessions (id, course_run_id, title, starts_at, ends_at, location_text, sort_order, session_type, is_required)
select
  v.id::uuid,
  v.course_run_id::uuid,
  v.title::text,
  v.starts_at::timestamp with time zone,
  v.ends_at::timestamp with time zone,
  v.location_text::text,
  v.sort_order::smallint,
  v.session_type::text,
  v.is_required::boolean
from (values
  ('f1010000-0000-0000-0005-000000000001', 'b1010000-0000-0000-0000-000000000005', 'Samling 1', '2026-04-24 07:00:00+00', '2026-04-26 14:00:00+00', 'Fana GK', '1', 'regular', 'true'),
  ('f1010000-0000-0000-0005-000000000002', 'b1010000-0000-0000-0000-000000000005', 'Ungdomsdriven', '2026-07-01 07:00:00+00', '2026-07-03 14:00:00+00', 'Hafjell GK', '2', 'youth_drive', 'false'),
  ('f1010000-0000-0000-0005-000000000003', 'b1010000-0000-0000-0000-000000000005', 'Samling 2', '2026-09-12 07:00:00+00', '2026-09-13 14:00:00+00', 'Fana GK', '3', 'regular', 'true'),
  ('f1020000-0000-0000-0000-000000000001', 'b1020000-0000-0000-0000-000000000001', 'Samling 1', '2026-03-20 12:00:00+00', '2026-03-20 17:00:00+00', 'Elverum / Terningen Arena', '1', 'regular', 'true'),
  ('f1020000-0000-0000-0000-000000000002', 'b1020000-0000-0000-0000-000000000001', 'Samling 2', '2026-05-01 07:00:00+00', '2026-05-03 14:00:00+00', 'Elverum Golfklubb', '2', 'regular', 'true'),
  ('f1020000-0000-0000-0000-000000000003', 'b1020000-0000-0000-0000-000000000001', 'Samling 3', '2026-09-18 07:00:00+00', '2026-09-18 14:00:00+00', 'Elverum Golfklubb', '3', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000001', 'b1030000-0000-0000-0000-000000000001', 'Samling 1', '2026-02-15 08:00:00+00', '2026-02-15 15:00:00+00', 'I forlengelse av fellessamling 1', '1', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000002', 'b1030000-0000-0000-0000-000000000001', 'Samling 2', '2026-03-13 08:00:00+00', '2026-03-15 15:00:00+00', null, '2', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000003', 'b1030000-0000-0000-0000-000000000001', 'Samling 3', '2026-05-08 07:00:00+00', '2026-05-10 14:00:00+00', null, '3', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000004', 'b1030000-0000-0000-0000-000000000001', 'Samling 4', '2026-09-20 07:00:00+00', '2026-09-20 14:00:00+00', 'I forlengelse av fellessamling 2', '4', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000005', 'b1030000-0000-0000-0000-000000000001', 'Samling 5', '2027-02-07 08:00:00+00', '2027-02-07 15:00:00+00', 'I forbindelse med fellessamling 3', '5', 'regular', 'true'),
  ('f1030000-0000-0000-0000-000000000006', 'b1030000-0000-0000-0000-000000000001', 'Samling 6', '2027-03-19 08:00:00+00', '2027-03-21 15:00:00+00', null, '6', 'regular', 'true')
) as v (id, course_run_id, title, starts_at, ends_at, location_text, sort_order, session_type, is_required)
on conflict do nothing;

-- media_assets: 6 rader
insert into public.media_assets (id, storage_path, original_filename, mime_type, byte_size, alt_text, sha256, scan_status, scan_error_code, scanned_at, uploaded_by, created_at)
select
  v.id::uuid,
  v.storage_path::text,
  v.original_filename::text,
  v.mime_type::text,
  v.byte_size::bigint,
  v.alt_text::text,
  v.sha256::text,
  v.scan_status::media_scan_status,
  v.scan_error_code::text,
  v.scanned_at::timestamp with time zone,
  v.uploaded_by::uuid,
  v.created_at::timestamp with time zone
from (values
  ('a2300000-0000-0000-0000-000000000001', 'demo/ballfluktslover-pensum.pdf', 'ballfluktslover-pensum.pdf', 'application/pdf', '24576', null, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'clean', null, '2026-08-20 07:15:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:10:00+00'),
  ('a2300000-0000-0000-0000-000000000002', 'demo/ballfluktslover-undervisning.pptx', 'ballfluktslover-undervisning.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '53248', null, 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'clean', null, '2026-08-20 07:25:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:20:00+00'),
  ('a2300000-0000-0000-0000-000000000003', 'demo/observasjonsskjema.xlsx', 'observasjonsskjema.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '18432', null, 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc', 'clean', null, '2026-08-20 07:35:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:30:00+00'),
  ('a2300000-0000-0000-0000-000000000004', 'demo/samling1-presentasjon.pptx', 'samling1-presentasjon.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '47104', null, 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', 'clean', null, '2026-08-20 07:45:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:40:00+00'),
  ('a2300000-0000-0000-0000-000000000005', 'demo/ballflukt-fagvideo.mp4', 'ballflukt-fagvideo.mp4', 'video/mp4', '1048576', null, 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff', 'clean', null, '2026-08-20 07:55:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:50:00+00'),
  ('a2300000-0000-0000-0000-000000000006', 'demo/ballflukt-fagvideo.vtt', 'ballflukt-fagvideo.vtt', 'text/vtt', '2048', null, 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd', 'clean', null, '2026-08-20 07:55:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:50:00+00')
) as v (id, storage_path, original_filename, mime_type, byte_size, alt_text, sha256, scan_status, scan_error_code, scanned_at, uploaded_by, created_at)
on conflict do nothing;

-- content_items: 3 rader
insert into public.content_items (id, kind, slug, title, locale, created_by, created_at)
select
  v.id::uuid,
  v.kind::content_kind,
  v.slug::text,
  v.title::text,
  v.locale::text,
  v.created_by::uuid,
  v.created_at::timestamp with time zone
from (values
  ('a2000000-0000-0000-0000-000000000001', 'lesson', 'ballfluktslover-og-balltreff', 'Ballfluktslover og balltreff', 'nb-NO', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:00:00+00'),
  ('a2000000-0000-0000-0000-000000000002', 'lesson', 'velkommen-til-trener-3', 'Velkommen til Trener 3', 'nb-NO', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 06:00:00+00'),
  ('a2000000-0000-0000-0000-000000000003', 'lesson', 'planlegging-av-treningsokt', 'Planlegging av treningsøkt', 'nb-NO', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 06:10:00+00')
) as v (id, kind, slug, title, locale, created_by, created_at)
on conflict do nothing;

-- content_revisions: 6 rader
insert into public.content_revisions (id, content_item_id, revision_number, status, document, change_note, created_by, created_at, published_by, published_at, updated_at)
select
  v.id::uuid,
  v.content_item_id::uuid,
  v.revision_number::integer,
  v.status::revision_status,
  v.document::jsonb,
  v.change_note::text,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.published_by::uuid,
  v.published_at::timestamp with time zone,
  v.updated_at::timestamp with time zone
from (values
  ('a2100000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', '1', 'published', '{"blocks": [{"text": "Ballfluktslover og balltreff", "type": "heading", "level": 2}, {"text": "Lær hvordan kølleblad og svingbane påvirker ballens startretning og kurve.", "type": "paragraph"}, {"text": "Observer startretningen før du vurderer ballens kurve.", "tone": "practice", "type": "callout", "title": "Ta med til samling"}, {"url": "https://ondemand.trackmangolf.com/example", "type": "video", "provider": "trackman", "required": true, "captionsConfirmedAtProvider": true}, {"type": "video", "assetId": "a2300000-0000-0000-0000-000000000005", "provider": "uploaded", "required": true, "captionsAssetId": "a2300000-0000-0000-0000-000000000006"}], "format": "short_page", "locale": "nb-NO"}', 'Første publiserte versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:00:00+00', '2026-08-20 08:00:00+00'),
  ('a2100000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000001', '2', 'draft', '{"blocks": [{"text": "Ballfluktslover og balltreff", "type": "heading", "level": 2}, {"text": "Lær hvordan kølleblad og svingbane påvirker ballens startretning og kurve.", "type": "paragraph"}, {"text": "Observer startretningen før du vurderer ballens kurve.", "tone": "practice", "type": "callout", "title": "Ta med til samling"}, {"url": "https://ondemand.trackmangolf.com/example", "type": "video", "provider": "trackman", "required": true, "captionsConfirmedAtProvider": true}, {"type": "video", "assetId": "a2300000-0000-0000-0000-000000000005", "provider": "uploaded", "required": true, "captionsAssetId": "a2300000-0000-0000-0000-000000000006"}], "format": "short_page", "locale": "nb-NO"}', 'Kladd fra publisert versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:00:00+00', null, null, '2026-08-20 08:00:00+00'),
  ('a2100000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000002', '1', 'published', '{"blocks": [{"text": "Velkommen til Trener 3", "type": "heading", "level": 2}, {"text": "Her får du oversikt over læringsløpet, samlingene og hva som anbefales før neste samling.", "type": "paragraph"}], "format": "short_page", "locale": "nb-NO"}', 'Første publiserte versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 06:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 06:05:00+00', '2026-08-20 06:05:00+00'),
  ('a2100000-0000-0000-0000-000000000004', 'a2000000-0000-0000-0000-000000000002', '2', 'draft', '{"blocks": [{"text": "Velkommen til Trener 3", "type": "heading", "level": 2}, {"text": "Her får du oversikt over læringsløpet, samlingene og hva som anbefales før neste samling.", "type": "paragraph"}], "format": "short_page", "locale": "nb-NO"}', 'Kladd fra publisert versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 06:05:00+00', null, null, '2026-08-20 06:05:00+00'),
  ('a2100000-0000-0000-0000-000000000005', 'a2000000-0000-0000-0000-000000000003', '1', 'published', '{"blocks": [{"text": "Planlegging av treningsøkt", "type": "heading", "level": 2}, {"text": "Lag en tydelig plan med mål, aktivitet og en kort vurdering etter økten.", "type": "paragraph"}, {"text": "Ta med ett eksempel fra egen klubb.", "tone": "practice", "type": "callout", "title": "Før samling"}], "format": "short_page", "locale": "nb-NO"}', 'Første publiserte versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 06:10:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 06:15:00+00', '2026-08-20 06:15:00+00'),
  ('a2100000-0000-0000-0000-000000000006', 'a2000000-0000-0000-0000-000000000003', '2', 'draft', '{"blocks": [{"text": "Planlegging av treningsøkt", "type": "heading", "level": 2}, {"text": "Lag en tydelig plan med mål, aktivitet og en kort vurdering etter økten.", "type": "paragraph"}, {"text": "Ta med ett eksempel fra egen klubb.", "tone": "practice", "type": "callout", "title": "Før samling"}], "format": "short_page", "locale": "nb-NO"}', 'Kladd fra publisert versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 06:15:00+00', null, null, '2026-08-20 06:15:00+00')
) as v (id, content_item_id, revision_number, status, document, change_note, created_by, created_at, published_by, published_at, updated_at)
on conflict do nothing;

-- resource_items: 4 rader
insert into public.resource_items (id, title, description, audience, content_item_id, course_run_id, created_by, created_at, course_session_id)
select
  v.id::uuid,
  v.title::text,
  v.description::text,
  v.audience::resource_audience,
  v.content_item_id::uuid,
  v.course_run_id::uuid,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.course_session_id::uuid
from (values
  ('a2200000-0000-0000-0000-000000000001', 'Pensum som PDF', 'Nedlastbar versjon av pensumet.', 'course_members', 'a2000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:15:00+00', null),
  ('a2200000-0000-0000-0000-000000000002', 'Undervisningspresentasjon', 'PowerPoint for kurslærere.', 'teachers', 'a2000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:25:00+00', 'f1030000-0000-0000-0000-000000000001'),
  ('a2200000-0000-0000-0000-000000000003', 'Observasjonsskjema', 'Excel-ark som kan brukes under praksis.', 'course_members', 'a2000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:35:00+00', null),
  ('a2200000-0000-0000-0000-000000000004', 'Presentasjon fra Samling 1', 'Lysbildene som ble vist på samlingen.', 'course_members', null, 'b1030000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:45:00+00', 'f1030000-0000-0000-0000-000000000001')
) as v (id, title, description, audience, content_item_id, course_run_id, created_by, created_at, course_session_id)
on conflict do nothing;

-- resource_revisions: 8 rader
insert into public.resource_revisions (id, resource_item_id, revision_number, status, media_asset_id, change_note, created_by, created_at, published_by, published_at, updated_at)
select
  v.id::uuid,
  v.resource_item_id::uuid,
  v.revision_number::integer,
  v.status::revision_status,
  v.media_asset_id::uuid,
  v.change_note::text,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.published_by::uuid,
  v.published_at::timestamp with time zone,
  v.updated_at::timestamp with time zone
from (values
  ('a2400000-0000-0000-0000-000000000001', 'a2200000-0000-0000-0000-000000000001', '1', 'published', 'a2300000-0000-0000-0000-000000000001', 'Første publisering', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:15:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:16:00+00', '2026-08-20 07:16:00+00'),
  ('a2400000-0000-0000-0000-000000000002', 'a2200000-0000-0000-0000-000000000001', '2', 'draft', 'a2300000-0000-0000-0000-000000000001', 'Kladd fra publisert versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:16:00+00', null, null, '2026-08-20 07:16:00+00'),
  ('a2400000-0000-0000-0000-000000000003', 'a2200000-0000-0000-0000-000000000002', '1', 'published', 'a2300000-0000-0000-0000-000000000002', 'Første publisering', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:25:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:26:00+00', '2026-08-20 07:26:00+00'),
  ('a2400000-0000-0000-0000-000000000004', 'a2200000-0000-0000-0000-000000000002', '2', 'draft', 'a2300000-0000-0000-0000-000000000002', 'Kladd fra publisert versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:26:00+00', null, null, '2026-08-20 07:26:00+00'),
  ('a2400000-0000-0000-0000-000000000005', 'a2200000-0000-0000-0000-000000000003', '1', 'published', 'a2300000-0000-0000-0000-000000000003', 'Første publisering', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:35:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:36:00+00', '2026-08-20 07:36:00+00'),
  ('a2400000-0000-0000-0000-000000000006', 'a2200000-0000-0000-0000-000000000003', '2', 'draft', 'a2300000-0000-0000-0000-000000000003', 'Kladd fra publisert versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:36:00+00', null, null, '2026-08-20 07:36:00+00'),
  ('a2400000-0000-0000-0000-000000000007', 'a2200000-0000-0000-0000-000000000004', '1', 'published', 'a2300000-0000-0000-0000-000000000004', 'Første publisering', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:45:00+00', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:46:00+00', '2026-08-20 07:46:00+00'),
  ('a2400000-0000-0000-0000-000000000008', 'a2200000-0000-0000-0000-000000000004', '2', 'draft', 'a2300000-0000-0000-0000-000000000004', 'Kladd fra publisert versjon', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 07:46:00+00', null, null, '2026-08-20 07:46:00+00')
) as v (id, resource_item_id, revision_number, status, media_asset_id, change_note, created_by, created_at, published_by, published_at, updated_at)
on conflict do nothing;

-- learning_paths: 3 rader
insert into public.learning_paths (id, course_run_id, title, status, created_by, created_at, published_by, published_at)
select
  v.id::uuid,
  v.course_run_id::uuid,
  v.title::text,
  v.status::learning_path_status,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.published_by::uuid,
  v.published_at::timestamp with time zone
from (values
  ('a1a00000-0000-0000-0000-000000000005', 'b1010000-0000-0000-0000-000000000005', 'Trener 1 · praksis', 'draft', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.235212+00', null, null),
  ('a2a00000-0000-0000-0000-000000000002', 'b1020000-0000-0000-0000-000000000001', 'Trener 2 · pensum', 'draft', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', null, null),
  ('a3000000-0000-0000-0000-000000000001', 'b1030000-0000-0000-0000-000000000001', 'Trener 3 · 2026–2027', 'draft', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:10:00+00', null, null)
) as v (id, course_run_id, title, status, created_by, created_at, published_by, published_at)
on conflict do nothing;

-- modules: 17 rader
insert into public.modules (id, learning_path_id, title, description, sort_order, before_session_number)
select
  v.id::uuid,
  v.learning_path_id::uuid,
  v.title::text,
  v.description::text,
  v.sort_order::smallint,
  v.before_session_number::smallint
from (values
  ('a1b10000-0000-0000-0000-000000000001', 'a1a00000-0000-0000-0000-000000000005', 'Treneren og spilleren', 'Leses før samling 1. Rollen din som trener, og hvordan barn og unge vokser og utvikler seg.', '1', '1'),
  ('a1b10000-0000-0000-0000-000000000002', 'a1a00000-0000-0000-0000-000000000005', 'Golfteknikk', 'Leses før samling 1. Årsak og virkning i balltreffet: retning, skru og høyde.', '2', '1'),
  ('a1b10000-0000-0000-0000-000000000003', 'a1a00000-0000-0000-0000-000000000005', 'Impact', 'Leses før samling 2. Hvordan du bygger øvelser som trener både golf og Life Skills.', '3', '2'),
  ('a1b10000-0000-0000-0000-000000000005', 'a1a00000-0000-0000-0000-000000000005', 'Praksis i klubb', 'Praksis i egen klubb etter samling 1. Føres økt for økt i portalen.', '4', null),
  ('a2b10000-0000-0000-0000-000000000001', 'a2a00000-0000-0000-0000-000000000002', 'Golfteknikk', 'Leses før samling 1. Grunnlaget for arbeidet med balltreff og sving på samlingen.', '1', '1'),
  ('a2b10000-0000-0000-0000-000000000002', 'a2a00000-0000-0000-0000-000000000002', 'Spilleren og treningen', 'Leses før samling 2. Juniorenes utvikling og hvordan treningen bygges opp.', '2', '2'),
  ('a2b10000-0000-0000-0000-000000000003', 'a2a00000-0000-0000-0000-000000000002', 'Banen', 'Leses før samling 3. Strategi og valg på banen.', '3', '3'),
  ('a2b10000-0000-0000-0000-000000000004', 'a2a00000-0000-0000-0000-000000000002', 'Helse og verdier', 'Kan leses når som helst i løpet av kurset. Erstatter e-læringene fra NIF og Antidoping Norge.', '4', null),
  ('a2b10000-0000-0000-0000-000000000005', 'a2a00000-0000-0000-0000-000000000002', 'Eksamen', 'Eksamenene vurderes til godkjent eller ikke godkjent. Du har tre forsøk på hver.', '5', null),
  ('a2b10000-0000-0000-0000-000000000006', 'a2a00000-0000-0000-0000-000000000002', 'Praksis i klubb', 'Praksis med egen gruppe gjennom sesongen: plan før sesongstart, gjennomføring mellom samling 1 og 2, evaluering før samling 3.', '6', null),
  ('a3100000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'Kom i gang', 'Introduksjon og planlegging før første samling.', '1', null),
  ('a3100000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000001', 'Golfteknikk', 'Fagstoff om ballflukt, treff og trenerens observasjoner.', '2', null),
  ('a3100000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', 'Praksis', 'Registrering og godkjenning av praksistimer.', '3', null),
  ('a3100000-0000-0000-0000-000000000004', 'a3000000-0000-0000-0000-000000000001', 'Avslutning', 'Oppsummerende kunnskapsprøve.', '4', null),
  ('a3100000-0000-0000-0000-000000000005', 'a3000000-0000-0000-0000-000000000001', 'Innlevering', 'Skriftlig oppgave med vurdering og mulighet for utbedring.', '5', null),
  ('a3100000-0000-0000-0000-000000000006', 'a3000000-0000-0000-0000-000000000001', 'Fordypning', 'Frivillig fordypningsoppgave som vurderes med bokstavkarakter.', '6', null),
  ('a3b10000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'Eksamen', 'Eksamenene vurderes til godkjent eller ikke godkjent. Du har tre forsøk på hver.', '10', null)
) as v (id, learning_path_id, title, description, sort_order, before_session_number)
where exists (
  select 1 from public.learning_paths as lop
  where lop.id = v.learning_path_id::uuid and lop.status = 'draft'
)
on conflict do nothing;

-- activities: 43 rader
insert into public.activities (id, learning_path_id, module_id, title, description, activity_type, completion_mode, content_item_id, required, weight, sort_order, external_url, learning_objectives)
select
  v.id::uuid,
  v.learning_path_id::uuid,
  v.module_id::uuid,
  v.title::text,
  v.description::text,
  v.activity_type::learning_activity_type,
  v.completion_mode::activity_completion_mode,
  v.content_item_id::uuid,
  v.required::boolean,
  v.weight::integer,
  v.sort_order::smallint,
  v.external_url::text,
  v.learning_objectives::text[]
from (values
  ('a1c20000-0000-0000-0000-000000000001', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000001', 'Trenerrollen', 'Rollen som trener for unge golfspillere: relasjonen og de fem F-ene, kommunikasjon og tilbakemelding, en attraktiv treningshverdag med 7 av 10, og konkurranser. Erstatter NIFs e-læringer Trenerrollen og Relasjon.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-1/pensum/trenerrollen/', '{"Beskrive trenerens roller og hvorfor relasjonen til spilleren kommer først.","Bruke 7 av 10 til å justere vanskelighetsgraden i økta.","Legge til rette for konkurranser som øvingsarena etter barneidrettsbestemmelsene."}'),
  ('a1c30000-0000-0000-0000-000000000001', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Trenerrollen', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a1c20000-0000-0000-0000-000000000002', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000001', 'Aldersrelatert trening 1', 'Skjelettet, musklene, utholdenhet og motorikk hos barn og unge, med vekstspurt og relativ alder: samme årgang, ulik kropp. Erstatter NIFs e-læring Aldersrelatert trening 1.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-1/pensum/aldersrelatert-1/', '{"Forklare hvordan vekst og modning påvirker trening i barne- og ungdomsårene.","Tilpasse belastningen til spillere i vekstspurten.","Bruke kunnskap om motorisk utvikling i planleggingen av økter."}'),
  ('a1c30000-0000-0000-0000-000000000002', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Aldersrelatert trening 1', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a1c20000-0000-0000-0000-000000000003', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000002', 'Ballfluktslovene', 'Retning og høyde i ballflukten: face angle, club path, face to path, spin axis, dynamic loft, attack angle og launch angle, med levende modeller fra motoren.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-1/pensum/ballfluktslovene/', '{"Forstå årsak og virkning i balltreffet: hvordan face angle, club path, dynamic loft og attack angle skaper retning, skru og høyde."}'),
  ('a1c30000-0000-0000-0000-000000000003', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Ballfluktslovene', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a1c20000-0000-0000-0000-000000000004', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000003', 'Impact', 'NGFs trenerveileder Impact: ferdighetsnivå, blokk og random, og press som tre tannhjul på samme øvelse, de fem Life Skills med film, og en hel økt på treningsgreenen.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-1/pensum/impact/', '{"Velge én Life Skill og bygge en øvelse som krever den.","Justere ferdighetsnivå, blokk og random, og press hver for seg.","Skape fokus med oppmerkingen, ikke med ord."}'),
  ('a1c30000-0000-0000-0000-000000000004', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000003', 'Kontrollspørsmål: Impact', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a1c50000-0000-0000-0000-000000000005', 'a1a00000-0000-0000-0000-000000000005', 'a1b10000-0000-0000-0000-000000000005', 'Praksis i klubb', '45 timer praksis, med to obligatoriske arbeidskrav og minst to valgfrie.', 'practice', 'practice_approved', null, 'true', '1', '1', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000001', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000001', 'D-plane', 'Balltreffet i tre dimensjoner: D-plane, spin axis, spin loft, treffpunkt og Trackman-tallene. Bygger på Ballfluktslovene (T1).', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-2/pensum/d-plane/', '{"Lese balltreffet i tre dimensjoner og vite hva du ser etter på Trackman."}'),
  ('a2c30000-0000-0000-0000-000000000001', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: D-plane', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000002', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000001', 'Svinggeometri', 'Swing plane, swing direction, low point, svingsenter og ballposisjon: hvordan buen gir club path og attack angle, og hvordan det påvirker balltreffet.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-2/pensum/svinggeometri/', '{"Forstå hvordan svinggeometrien henger sammen og bestemmer club path og attack angle, og hvordan den påvirker balltreffet."}'),
  ('a2c30000-0000-0000-0000-000000000002', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000001', 'Kontrollspørsmål: Svinggeometri', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000003', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Juniorgolf', 'Utviklingstrappen, hvor norske juniorer står i dag og hva som skal til i trening, starttider og kostnader.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-2/pensum/juniorgolf/', '{"Lese og forklare utviklingstrappens kategorier og handicapintervaller for alderen 9 til 19 år.","Bruke datagrunnlaget om norske juniorer til å beskrive nåsituasjonen og hvorfor andelen på kurven endrer seg med alderen.","Regne på behov for trening, starttider og kostnader ut fra anbefalt progresjon."}'),
  ('a2c30000-0000-0000-0000-000000000003', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Juniorgolf', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000004', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Treningslære og kroppen', 'Treningsprinsippene, belastning og restitusjon, arbeidskrav og kapasitet, og kroppen i arbeid: muskler, nerver, sirkulasjon og energi. Første del av NIFs Aldersrelatert trening 2.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-2/pensum/treningslaere-og-kroppen/', '{"Forklare treningsprinsippene og forholdet mellom belastning og restitusjon.","Beskrive hvordan muskel-, nerve- og sirkulasjonssystemet og energiomsetningen virker ved trening."}'),
  ('a2c30000-0000-0000-0000-000000000004', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Treningslære og kroppen', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000005', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Trening av egenskapene', 'Kondisjon og utholdenhet med intensitetssoner og øktmodeller, muskelstyrke, hurtighet og spenst. Andre del av NIFs Aldersrelatert trening 2.', 'lesson', 'reach_end', null, 'false', '1', '5', 'https://trenerloypa.vercel.app/trener-2/pensum/trening-av-egenskapene/', '{"Velge intensitet og øktmodell ut fra alder og mål.","Forklare prinsippene for trening av muskelstyrke, hurtighet og spenst hos unge."}'),
  ('a2c30000-0000-0000-0000-000000000005', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000002', 'Kontrollspørsmål: Trening av egenskapene', null, 'quiz', 'quiz_pass', null, 'true', '1', '6', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000006', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000003', 'Banestrategi', 'Slagmønsteret på banen: ett slag, mønsteret, PEI og 80 %-ellipsen, lengde, bias og sikte, og hva det gjør med forventet score. Levende figurer fra banestrategimotoren.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-2/pensum/banestrategi/', '{"Forklare at et slag er ett utfall fra et mønster, og lese mønsteret som PEI og 80 %-ellipse.","Se hvordan lengde, bias og sikte flytter og former mønsteret på hullet.","Velge kølle og siktelinje ut fra forventet score, ikke ut fra det beste slaget."}'),
  ('a2c30000-0000-0000-0000-000000000006', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000003', 'Kontrollspørsmål: Banestrategi', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000007', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Sunn idrett for trenere', 'Vekst og utvikling, matkultur i idrettsmiljøet, for lite energi og REDs, spiseforstyrrelser og trenerens rolle i forebygging og bekymringssamtalen. Erstatter NIFs e-læring Sunn idrett for trenere.', 'lesson', 'reach_end', null, 'false', '1', '1', 'https://trenerloypa.vercel.app/trener-2/pensum/sunn-idrett/', '{"Kjenne tegn på lav energitilgjengelighet og spiseforstyrrelser.","Vite hva treneren skal gjøre ved bekymring, og hva som ikke er trenerens oppgave."}'),
  ('a2c30000-0000-0000-0000-000000000007', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Sunn idrett for trenere', null, 'quiz', 'quiz_pass', null, 'true', '1', '2', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000008', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Idrettsernæring 1', 'Idrettsernæringspyramiden, nok og variert mat, de tre B-ene og måltidsrytme for unge golfspillere. Erstatter NIFs e-læring Idrettsernæring 1.', 'lesson', 'reach_end', null, 'false', '1', '3', 'https://trenerloypa.vercel.app/trener-2/pensum/idrettsernaering-1/', '{"Forklare grunnmuren i idrettsernæring for unge spillere.","Hjelpe spillerne å planlegge måltider rundt skole og trening."}'),
  ('a2c30000-0000-0000-0000-000000000008', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Idrettsernæring 1', null, 'quiz', 'quiz_pass', null, 'true', '1', '4', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000009', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Idrettsernæring 2', 'Mat rundt trening og på turneringsdagen, kosttilskudd, energidrikk og tegn på nok energi. Erstatter NIFs e-læring Idrettsernæring 2.', 'lesson', 'reach_end', null, 'false', '1', '5', 'https://trenerloypa.vercel.app/trener-2/pensum/idrettsernaering-2/', '{"Gi råd om mat før, under og etter trening og på en turneringsdag.","Vurdere kosttilskudd og energidrikk kritisk."}'),
  ('a2c30000-0000-0000-0000-000000000009', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Idrettsernæring 2', null, 'quiz', 'quiz_pass', null, 'true', '1', '6', null, '{}'),
  ('a2c20000-0000-0000-0000-000000000010', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Ren Utøver', 'Antidopingreglene, dopinglisten og legemidler, dopingkontrollen, kosttilskudd, helsekonsekvenser og trenerens ansvar. Erstatter Antidoping Norges e-kurs Ren Utøver.', 'lesson', 'reach_end', null, 'false', '1', '7', 'https://trenerloypa.vercel.app/trener-2/pensum/ren-utover/', '{"Kjenne reglene og trenerens ansvar i antidopingarbeidet.","Vurdere risiko ved legemidler og kosttilskudd sammen med spilleren."}'),
  ('a2c30000-0000-0000-0000-000000000010', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000004', 'Kontrollspørsmål: Ren Utøver', null, 'quiz', 'quiz_pass', null, 'true', '1', '8', null, '{}'),
  ('a2c40000-0000-0000-0000-000000000002', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000005', 'D-plane og geometri', 'Lag en video der du presenterer D-plane og svinggeometri.', 'assignment', 'submission_approved', null, 'true', '1', '1', null, '{}'),
  ('a2c40000-0000-0000-0000-000000000003', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000005', 'Periodeplan', 'Lag sammen med utøveren minst to langsiktige mål over to måneder: ett for golfferdigheter og ett for livsferdigheter.', 'assignment', 'submission_approved', null, 'true', '1', '2', null, '{}'),
  ('a2c50000-0000-0000-0000-000000000001', 'a2a00000-0000-0000-0000-000000000002', 'a2b10000-0000-0000-0000-000000000006', 'Praksis i klubb', '75 timer praksis, med tre obligatoriske arbeidskrav og minst to valgfrie.', 'practice', 'practice_approved', null, 'true', '1', '1', null, '{}'),
  ('a3200000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000001', 'Velkommen til Trener 3', null, 'lesson', 'manual', 'a2000000-0000-0000-0000-000000000002', 'true', '2', '1', null, '{}'),
  ('a3200000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000001', 'Planlegging av treningsøkt', null, 'lesson', 'reach_end', 'a2000000-0000-0000-0000-000000000003', 'true', '2', '2', null, '{}'),
  ('a3200000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000002', 'Ballfluktslover og balltreff', null, 'lesson', 'reach_end', 'a2000000-0000-0000-0000-000000000001', 'true', '1', '1', null, '{}'),
  ('a3200000-0000-0000-0000-000000000004', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000002', 'Ekstra fordypning i ballflukt', null, 'lesson', 'manual', 'a2000000-0000-0000-0000-000000000001', 'false', '1', '2', null, '{}'),
  ('a3200000-0000-0000-0000-000000000005', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000003', 'Praksis i klubb', '90 timer praksis over to sesonger, med fire obligatoriske arbeidskrav og minst tre valgfrie.', 'practice', 'practice_approved', null, 'true', '1', '1', null, '{}'),
  ('a3200000-0000-0000-0000-000000000006', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000004', 'Kunnskapsprøve', null, 'knowledge_test', 'quiz_pass', null, 'true', '2', '1', null, '{}'),
  ('a3200000-0000-0000-0000-000000000007', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000005', 'Planlegg en inkluderende golføkt', null, 'assignment', 'submission_approved', null, 'true', '2', '1', null, '{}'),
  ('a3200000-0000-0000-0000-000000000008', 'a3000000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000006', 'Analyse av egen treningsøkt', null, 'assignment', 'submission_approved', null, 'false', '1', '1', null, '{}'),
  ('a3c40000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'a3b10000-0000-0000-0000-000000000001', 'Demonstration Ability Test (DAT)', 'Demonstrer ulike ballbaner og forklar D-plane, geometri og anatomi. Testen tar ca. 30 minutter og registreres av kurslæreren.', 'assignment', 'submission_approved', null, 'true', '1', '1', null, '{}'),
  ('a3c40000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000001', 'a3b10000-0000-0000-0000-000000000001', 'Årsplan del 1', 'Lag en årsplan sammen med utøveren etter NGFs årsplanmal, basert på utøverens mål, forutsetninger og utviklingsbehov.', 'assignment', 'submission_approved', null, 'true', '1', '2', null, '{}'),
  ('a3c40000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', 'a3b10000-0000-0000-0000-000000000001', 'Årsplan del 2', 'Gjennomfør et strukturert evalueringsmøte med utøveren du har fulgt gjennom året, bygd på årsplanen.', 'assignment', 'submission_approved', null, 'true', '1', '3', null, '{}')
) as v (id, learning_path_id, module_id, title, description, activity_type, completion_mode, content_item_id, required, weight, sort_order, external_url, learning_objectives)
where exists (
  select 1 from public.learning_paths as lop
  where lop.id = v.learning_path_id::uuid and lop.status = 'draft'
)
on conflict do nothing;

-- activity_prerequisites: 5 rader
insert into public.activity_prerequisites (learning_path_id, activity_id, prerequisite_activity_id)
select
  v.learning_path_id::uuid,
  v.activity_id::uuid,
  v.prerequisite_activity_id::uuid
from (values
  ('a3000000-0000-0000-0000-000000000001', 'a3200000-0000-0000-0000-000000000002', 'a3200000-0000-0000-0000-000000000001'),
  ('a3000000-0000-0000-0000-000000000001', 'a3200000-0000-0000-0000-000000000003', 'a3200000-0000-0000-0000-000000000002'),
  ('a3000000-0000-0000-0000-000000000001', 'a3200000-0000-0000-0000-000000000006', 'a3200000-0000-0000-0000-000000000001'),
  ('a3000000-0000-0000-0000-000000000001', 'a3200000-0000-0000-0000-000000000006', 'a3200000-0000-0000-0000-000000000002'),
  ('a3000000-0000-0000-0000-000000000001', 'a3200000-0000-0000-0000-000000000006', 'a3200000-0000-0000-0000-000000000003')
) as v (learning_path_id, activity_id, prerequisite_activity_id)
where exists (
  select 1 from public.learning_paths as lop
  where lop.id = v.learning_path_id::uuid and lop.status = 'draft'
)
on conflict do nothing;

-- question_versions: 75 rader
insert into public.question_versions (id, question_key, version_number, prompt, options, correct_option_id, points, created_by, created_at, published_at)
select
  v.id::uuid,
  v.question_key::text,
  v.version_number::integer,
  v.prompt::text,
  v.options::jsonb,
  v.correct_option_id::text,
  v.points::integer,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.published_at::timestamp with time zone
from (values
  ('a1d00000-0000-0000-0000-000000000001', 't1-trenerrollen-1', '1', 'Hvilke tre roller har du som trener for spillerne?', '[{"id": "a", "label": "Dommer, sjåfør og forelder"}, {"id": "b", "label": "Kunnskapsformidler, verdiformidler og rollemodell"}, {"id": "c", "label": "Instruktør, kaptein og selger"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000002', 't1-trenerrollen-2', '1', 'Hva er de fem F-ene?', '[{"id": "a", "label": "Fag, familie, fritid, fortid og fremtid"}, {"id": "b", "label": "Fart, fokus, form, flyt og forming"}, {"id": "c", "label": "Fair play, fellesskap, fysikk, ferdighet og framgang"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000003', 't1-trenerrollen-3', '1', 'En spiller klarer en øvelse fem av ti ganger. Hva sier 7 av 10?', '[{"id": "a", "label": "Gjør øvelsen vanskeligere"}, {"id": "b", "label": "Behold øvelsen til hun klarer ti av ti"}, {"id": "c", "label": "Gjør øvelsen lettere"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000004', 't1-trenerrollen-4', '1', 'Når når en korreksjon best fram?', '[{"id": "a", "label": "Mens spilleren slår, så hun kan rette det med en gang"}, {"id": "b", "label": "Etter slaget, konkret og om situasjonen, gjerne etter at du har spurt spilleren først"}, {"id": "c", "label": "Etter økta, samlet for hele gruppa"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000005', 't1-trenerrollen-5', '1', 'Til og med hvilket år regnes spillerne som barn i idretten?', '[{"id": "a", "label": "Året de fyller 12 år"}, {"id": "b", "label": "Året de fyller 10 år"}, {"id": "c", "label": "Året de fyller 15 år"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000006', 't1-aldersrelatert-1-1', '1', 'Når kommer vekstspurten, og hvem kommer først?', '[{"id": "a", "label": "I 14 til 18 års alder, guttene i snitt to år før jentene"}, {"id": "b", "label": "I 9 til 14 års alder, jentene i snitt to år før guttene"}, {"id": "c", "label": "Rundt 6 år, likt for jenter og gutter"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000007', 't1-aldersrelatert-1-2', '1', 'En spiller er midt i vekstspurten. Hva er rådet?', '[{"id": "a", "label": "Mer tøying og ekstra aktivitet, så kroppen tilpasser seg den nye lengden"}, {"id": "b", "label": "Øke styrke- og utholdenhetstreningen mens kroppen vokser"}, {"id": "c", "label": "Moderere den totale belastningen og prioritere teknikk, motorikk og mestring"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000008', 't1-aldersrelatert-1-3', '1', 'Hvor kommer det meste av styrkefremgangen hos barn fra?', '[{"id": "a", "label": "Bedre koordinasjon og et nervesystem som aktiverer musklene bedre"}, {"id": "b", "label": "Større muskler"}, {"id": "c", "label": "Flere hurtige muskelfibre"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000009', 't1-aldersrelatert-1-4', '1', 'Hvordan bør utholdenhet trenes for barn?', '[{"id": "a", "label": "Med jevn løping over lang tid"}, {"id": "b", "label": "Med systematisk anaerob trening"}, {"id": "c", "label": "Gjennom lek, der leken og lysten bestemmer intervallene, ikke klokka"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000010', 't1-aldersrelatert-1-5', '1', 'En 14-åring som har truffet godt, treffer plutselig dårlig etter å ha vokst mye. Hva kan det være?', '[{"id": "a", "label": "En hengsleperiode, som er midlertidig"}, {"id": "b", "label": "Tegn på at svingen må bygges om"}, {"id": "c", "label": "Manglende motivasjon"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000011', 't1-ballfluktslovene-1', '1', 'Hva er face angle?', '[{"id": "a", "label": "Retningen køllehodet beveger seg i ved balltreffet"}, {"id": "b", "label": "Retningen bladet peker i balltreffet"}, {"id": "c", "label": "Loftet bladet har i balltreffet"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000012', 't1-ballfluktslovene-2', '1', 'Hvor starter ballen?', '[{"id": "a", "label": "Mellom face angle og club path, nærmest face angle"}, {"id": "b", "label": "Mellom face angle og club path, nærmest club path"}, {"id": "c", "label": "Alltid i retning club path"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000013', 't1-ballfluktslovene-3', '1', 'Bladet peker rett på mål, og club path er −4°. Hva gjør ballen for en høyrehendt spiller?', '[{"id": "a", "label": "Den går rett, fordi bladet peker på mål"}, {"id": "b", "label": "Den skrur til venstre"}, {"id": "c", "label": "Den skrur til høyre, fordi bladet er åpent i forhold til club path"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000014', 't1-ballfluktslovene-4', '1', 'Skaftet lener fram mot mål i treffet. Hva skjer med dynamic loft?', '[{"id": "a", "label": "Det blir mindre enn loftet kølla er laget med"}, {"id": "b", "label": "Det blir større enn loftet kølla er laget med"}, {"id": "c", "label": "Det er uendret"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000015', 't1-ballfluktslovene-5', '1', 'Hvorfor er det lettere å slå rett med en pitching wedge enn med driver?', '[{"id": "a", "label": "Wedgen har mindre face angle"}, {"id": "b", "label": "Driveren går lengre, så de samme gradene gir flere meter til siden"}, {"id": "c", "label": "Wedgen har alltid nøytral club path"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000016', 't1-impact-1', '1', 'Hva er de tre tannhjulene i en øvelse?', '[{"id": "a", "label": "Teknikk, taktikk og strategi"}, {"id": "b", "label": "Les, planlegg og utfør"}, {"id": "c", "label": "Ferdighetsnivå, blokk eller random, og press"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000017', 't1-impact-2', '1', 'Hva er forskjellen på blokk og random trening?', '[{"id": "a", "label": "Blokk er samme sted og mål hver gang og trener utførelsen. Random bytter sted og mål og trener lesing og planlegging"}, {"id": "b", "label": "Blokk er trening alene, random er trening i gruppe"}, {"id": "c", "label": "Blokk er for øvede spillere, random for nybegynnere"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000018', 't1-impact-3', '1', 'Hva er forskjellen på å gjøre og å klare en øvelse?', '[{"id": "a", "label": "Å gjøre er med trener, å klare er uten"}, {"id": "b", "label": "Å gjøre er å slå. Å klare er å måtte lykkes for å kunne gå videre"}, {"id": "c", "label": "Det er to ord for det samme"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000019', 't1-impact-4', '1', 'Hvordan trener du en Life Skill, for eksempel mental utholdenhet?', '[{"id": "a", "label": "Du forklarer spilleren hvorfor ferdigheten er viktig"}, {"id": "b", "label": "Du gir ros hver gang spilleren treffer"}, {"id": "c", "label": "Du designer øvelsen så den krever ferdigheten, og veileder på situasjonene som oppstår"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1d00000-0000-0000-0000-000000000020', 't1-impact-5', '1', 'Hvor går skillet på stressnivåskalaen mellom Level 1–2 og Level 3–4?', '[{"id": "a", "label": "Mellom å øve med og å spille mot"}, {"id": "b", "label": "Mellom å trene inne og ute"}, {"id": "c", "label": "Mellom korte og lange slag"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a2d00000-0000-0000-0000-000000000001', 't2-d-plane-1', '1', 'Hva er D-plane?', '[{"id": "a", "label": "Planet skaftet beveger seg i gjennom nedsvingen"}, {"id": "b", "label": "Planet mellom retningen slagflaten peker og retningen køllehodet beveger seg i treffet"}, {"id": "c", "label": "Vinkelen mellom skaftet og bakken i treffet"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000002', 't2-d-plane-2', '1', 'Mer spin loft med samme club speed gir …', '[{"id": "a", "label": "mer spinn, høyere launch og mindre ball speed"}, {"id": "b", "label": "mer spinn, lavere launch og mer ball speed"}, {"id": "c", "label": "mindre spinn, høyere launch og mer ball speed"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000003', 't2-d-plane-3', '1', 'Samme face to path med wedge og driver. Hvilken kølle skrur ballen mest, og hvorfor?', '[{"id": "a", "label": "Wedgen, fordi mer loft gir mer spinn"}, {"id": "b", "label": "De skrur like mye, fordi face to path alene bestemmer kurven"}, {"id": "c", "label": "Driveren, fordi lite spin loft gjør at D-plane vipper mer"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000004', 't2-d-plane-4', '1', 'Skaftet står flatere i treffet enn kølla er laget for, så tåa kommer opp. Hva skjer med slagflaten for en høyrehendt spiller?', '[{"id": "a", "label": "Den peker mer mot venstre, og mest med køller med mye loft"}, {"id": "b", "label": "Den peker mer mot høyre, og mest med køller med lite loft"}, {"id": "c", "label": "Retningen er uendret, bare loftet øker"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000005', 't2-d-plane-5', '1', 'En høyrehendt spiller treffer driveren mot tåa. Face angle og club path er 0°. Hva gjør ballen?', '[{"id": "a", "label": "Den starter til venstre og skrur mot høyre"}, {"id": "b", "label": "Den starter til høyre og skrur tilbake mot venstre"}, {"id": "c", "label": "Den går rett, men kortere"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000006', 't2-svinggeometri-1', '1', 'Hva er low point?', '[{"id": "a", "label": "Punktet der køllehodet treffer ballen"}, {"id": "b", "label": "Det laveste punktet hendene har i nedsvingen"}, {"id": "c", "label": "Det laveste punktet på svingbuen, målt før eller etter ballen"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000007', 't2-svinggeometri-2', '1', 'Kølla treffer ballen før low point. Hva stemmer da?', '[{"id": "a", "label": "Attack angle er negativ og club path positiv"}, {"id": "b", "label": "Attack angle er positiv og club path negativ"}, {"id": "c", "label": "Attack angle og club path er begge null"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000008', 't2-svinggeometri-3', '1', 'Spilleren flytter svingsenteret mot mål uten å flytte ballen. Hva skjer?', '[{"id": "a", "label": "Attack angle blir mer positiv og club path mer negativ"}, {"id": "b", "label": "Attack angle blir mer negativ og club path mer positiv"}, {"id": "c", "label": "Ingenting, fordi buen er den samme"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000009', 't2-svinggeometri-4', '1', 'Hva er forskjellen på swing direction og club path?', '[{"id": "a", "label": "Det er to navn på det samme"}, {"id": "b", "label": "Swing direction måles fra siden, club path ovenfra"}, {"id": "c", "label": "Swing direction er hvor hele buen peker, club path er retningen køllehodet har i treffet"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000010', 't2-svinggeometri-5', '1', 'Svingsenteret flyttes like mye med wedge og med driver. Hva endres mest?', '[{"id": "a", "label": "Attack angle med wedgen og club path med driveren"}, {"id": "b", "label": "Club path med wedgen og attack angle med driveren"}, {"id": "c", "label": "Begge tallene endres like mye med begge køllene"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000011', 't2-juniorgolf-1', '1', 'Hva setter utviklingstrappen opp mot hverandre?', '[{"id": "a", "label": "Antall treningstimer og alder"}, {"id": "b", "label": "Handicap og alder fra 9 til 19 år"}, {"id": "c", "label": "Turneringsresultater og handicap"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000012', 't2-juniorgolf-2', '1', 'Hvor stor andel av juniorene i NGF-registeret lå på eller over utviklingskurven i 2025?', '[{"id": "a", "label": "Under 3 prosent"}, {"id": "b", "label": "Omtrent 13 prosent"}, {"id": "c", "label": "Omtrent en tredjedel"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000013', 't2-juniorgolf-3', '1', 'En junior ligger under utviklingskurven. Hva stemmer?', '[{"id": "a", "label": "Junioren er i faresonen"}, {"id": "b", "label": "Junioren regnes som Talent og toppidrett"}, {"id": "c", "label": "Det er ikke det samme som å være i faresonen"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000014', 't2-juniorgolf-4', '1', 'Hvordan endrer anbefalt trening seg med alderen?', '[{"id": "a", "label": "Den er lik for alle fra 9 til 19 år"}, {"id": "b", "label": "Den øker: flere treningsuker, flere baller og flere runder i uken"}, {"id": "c", "label": "Den går ned når skolen krever mer"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000015', 't2-juniorgolf-5', '1', 'Hvor stor del av starttidene har juniorer under 20 år?', '[{"id": "a", "label": "Omtrent én av 18"}, {"id": "b", "label": "Omtrent én av 3"}, {"id": "c", "label": "Omtrent halvparten"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000016', 't2-treningslaere-og-kroppen-1', '1', 'Hva betyr spesifisitet som treningsprinsipp?', '[{"id": "a", "label": "Alle i gruppa trener likt"}, {"id": "b", "label": "Tren mest mulig variert uten en fast plan"}, {"id": "c", "label": "Tren på det spilleren skal bli god på"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000017', 't2-treningslaere-og-kroppen-2', '1', 'Hva skjer når belastning og restitusjon ikke står i forhold til hverandre?', '[{"id": "a", "label": "For lite hvile gir overtrening, for mye hvile gir liten effekt"}, {"id": "b", "label": "For lite hvile gir raskere framgang"}, {"id": "c", "label": "Hvile betyr lite for unge spillere"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000018', 't2-treningslaere-og-kroppen-3', '1', 'Hva sier prinsippet om progresjon?', '[{"id": "a", "label": "Jo bedre trent spilleren er, desto mindre skal til"}, {"id": "b", "label": "Jo bedre trent spilleren er, desto mer skal til"}, {"id": "c", "label": "Samme trening gir samme framgang uansett nivå"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000019', 't2-treningslaere-og-kroppen-4', '1', 'Når er en muskel sterkest?', '[{"id": "a", "label": "Når den blir kortere mens den arbeider"}, {"id": "b", "label": "Når den holder samme lengde"}, {"id": "c", "label": "Når den bremser, altså blir lengre mens den arbeider"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000020', 't2-treningslaere-og-kroppen-5', '1', 'Hva er hovedgrunnen til at oksygenopptaket øker med trening?', '[{"id": "a", "label": "Hjertets slagvolum øker"}, {"id": "b", "label": "Lungene blir større"}, {"id": "c", "label": "Makspulsen øker"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000021', 't2-trening-av-egenskapene-1', '1', 'Hva er forskjellen på kondisjon og utholdenhet?', '[{"id": "a", "label": "Det er to ord for det samme"}, {"id": "b", "label": "Kondisjon er det maksimale oksygenopptaket, utholdenhet er å holde prestasjonen gjennom aktiviteten"}, {"id": "c", "label": "Utholdenhet er det maksimale oksygenopptaket, kondisjon er å holde prestasjonen gjennom aktiviteten"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000022', 't2-trening-av-egenskapene-2', '1', 'Hva er viktigst for barn?', '[{"id": "a", "label": "Utholdenhet. Vekten på kondisjon øker fra 15 til 16 år"}, {"id": "b", "label": "Maksimal kondisjon fra 9 år"}, {"id": "c", "label": "Maksimal styrke før puberteten"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000023', 't2-trening-av-egenskapene-3', '1', 'Hva stemmer om trening med høy intensitet?', '[{"id": "a", "label": "Den gir liten effekt for unge"}, {"id": "b", "label": "Den skal alltid kjøres til total utmattelse"}, {"id": "c", "label": "Den gir mye effekt på kort tid, men skal ikke kjøres til total utmattelse"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000024', 't2-trening-av-egenskapene-4', '1', 'Hva bør styrketrening for barn og unge legge vekt på?', '[{"id": "a", "label": "Tunge løft for maksimal styrke så tidlig som mulig"}, {"id": "b", "label": "Allsidig utvikling og teknikk, og lite maksimal styrke"}, {"id": "c", "label": "Ingenting, styrketrening bør vente til de er voksne"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000025', 't2-trening-av-egenskapene-5', '1', 'Hvordan legges hurtighetstrening opp?', '[{"id": "a", "label": "4 til 8 korte drag med høy innsats og gode pauser, høyst 1 til 2 ganger i uken"}, {"id": "b", "label": "Mange lange drag med korte pauser, hver dag"}, {"id": "c", "label": "Rolig tempo over lang tid"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000026', 't2-banestrategi-1', '1', 'Hvordan bør et slag på banen vurderes?', '[{"id": "a", "label": "Ut fra hvor ballen endte"}, {"id": "b", "label": "Ut fra det beste slaget spilleren kan slå"}, {"id": "c", "label": "Som ett utfall fra et mønster: vurder valget, ikke utfallet"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000027', 't2-banestrategi-2', '1', 'Hva er PEI?', '[{"id": "a", "label": "Gjennomsnittlig bom delt på lengden på slaget"}, {"id": "b", "label": "Andelen fairwaytreff i en runde"}, {"id": "c", "label": "Avstanden til flagget etter innspillet"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000028', 't2-banestrategi-3', '1', 'En spiller har PEI 7 %. Snittbommen er 7 meter på 100 meter. Hva er den på 200 meter?', '[{"id": "a", "label": "7 meter"}, {"id": "b", "label": "14 meter"}, {"id": "c", "label": "28 meter"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000029', 't2-banestrategi-4', '1', 'Hva gjør bias med slagmønsteret?', '[{"id": "a", "label": "Det gjør mønsteret større"}, {"id": "b", "label": "Det gjør mønsteret mindre"}, {"id": "c", "label": "Det flytter hele mønsteret uten å endre spredningen"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000030', 't2-banestrategi-5', '1', 'Mønsteret til spilleren er større enn greenen. Hva er ofte det beste siktet?', '[{"id": "a", "label": "Midten av greenen"}, {"id": "b", "label": "Flagget"}, {"id": "c", "label": "Den siden av greenen som har mest fare"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000031', 't2-sunn-idrett-1', '1', 'Du er bekymret for en spiller. Hva gjør du?', '[{"id": "a", "label": "Venter til du er helt sikker"}, {"id": "b", "label": "Tar tak tidlig og ber om en samtale, og prøver igjen hvis du blir avvist"}, {"id": "c", "label": "Spør lagkameratene om hva de har sett"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000032', 't2-sunn-idrett-2', '1', 'Hva er rollen din når en spiller strever med mat og kropp?', '[{"id": "a", "label": "Du er støtte, ikke behandler, og skal ikke sitte med bekymringen alene"}, {"id": "b", "label": "Du lager en kostplan og følger den opp"}, {"id": "c", "label": "Du holder det for deg selv så spilleren ikke mister tilliten"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000033', 't2-sunn-idrett-3', '1', 'Når er det særlig viktig å følge med?', '[{"id": "a", "label": "Bare i konkurransesesongen"}, {"id": "b", "label": "Bare hos spillere som satser mot toppen"}, {"id": "c", "label": "I puberteten og overgangen til senior, ved slanking og ved skade eller sykdom"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000034', 't2-sunn-idrett-4', '1', 'Hva er rådet om å kommentere kropp?', '[{"id": "a", "label": "Positive kommentarer er alltid bra"}, {"id": "b", "label": "Ikke kommenter din egen eller andres kropp, verken positivt eller negativt"}, {"id": "c", "label": "Kommenter bare kroppen til de som presterer godt"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000035', 't2-sunn-idrett-5', '1', 'Helsen til en ung spiller er i fare. Hva gjør du?', '[{"id": "a", "label": "Informerer foreldrene, og sier til spilleren hvem du kontakter og hva du vil si"}, {"id": "b", "label": "Lover spilleren at ingen får vite noe"}, {"id": "c", "label": "Kontakter foreldrene uten å si det til spilleren"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000036', 't2-idrettsernaering-1-1', '1', 'Hva er grunnmuren i idrettsernæring?', '[{"id": "a", "label": "Kosttilskudd tilpasset idretten"}, {"id": "b", "label": "Måltidet rett før konkurranse"}, {"id": "c", "label": "Hverdagskosten: nok mat, variert mat og god måltidsrytme"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000037', 't2-idrettsernaering-1-2', '1', 'Hva er de tre B-ene i hvert måltid?', '[{"id": "a", "label": "Bensin, beskyttelse og byggesteiner"}, {"id": "b", "label": "Brød, bær og bønner"}, {"id": "c", "label": "Balanse, begrensning og belønning"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000038', 't2-idrettsernaering-1-3', '1', 'Hva stemmer om protein for unge spillere?', '[{"id": "a", "label": "Unge som trener mye, trenger proteinpulver"}, {"id": "b", "label": "Vanlig mat gir nok, og overskuddet blir ikke til muskler"}, {"id": "c", "label": "Jo mer protein, desto mer muskler"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000039', 't2-idrettsernaering-1-4', '1', 'Hvilken måltidsrytme anbefales?', '[{"id": "a", "label": "Tre store måltider uten noe imellom"}, {"id": "b", "label": "Å spise bare når man er sulten"}, {"id": "c", "label": "Fire hovedmåltider og 1 til 3 mellommåltider, omtrent hver tredje til fjerde time"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000040', 't2-idrettsernaering-1-5', '1', 'En spiller har trening rett etter skolen. Hva er rådet?', '[{"id": "a", "label": "Et mellommåltid før økta"}, {"id": "b", "label": "Å vente med mat til etter treningen"}, {"id": "c", "label": "En energidrikk på vei til trening"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000041', 't2-idrettsernaering-2-1', '1', 'Hva bør spilleren spise før trening?', '[{"id": "a", "label": "Mest protein, rett før økta"}, {"id": "b", "label": "Mye karbohydrater, en til tre timer før"}, {"id": "c", "label": "Ingenting, trening på tom mage gir best effekt"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000042', 't2-idrettsernaering-2-2', '1', 'Hva bør spilleren spise etter trening?', '[{"id": "a", "label": "Karbohydrater og proteiner, og raskt når neste økt er snart"}, {"id": "b", "label": "Bare vann de første timene"}, {"id": "c", "label": "Ingenting før neste hovedmåltid"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000043', 't2-idrettsernaering-2-3', '1', 'Hva stemmer om kreatin for ungdom?', '[{"id": "a", "label": "Det anbefales fra 13 år"}, {"id": "b", "label": "Det er nødvendig for styrkeframgang"}, {"id": "c", "label": "Det har ingen bevist effekt hos ungdom og anbefales ikke"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000044', 't2-idrettsernaering-2-4', '1', 'Hva stemmer om energidrikk?', '[{"id": "a", "label": "Det er det samme som sportsdrikk"}, {"id": "b", "label": "Det er ikke anbefalt for unge, og er ikke det samme som sportsdrikk"}, {"id": "c", "label": "Det passer godt før en turneringsrunde"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000045', 't2-idrettsernaering-2-5', '1', 'Hva er tegn på at en spiller får i seg nok energi?', '[{"id": "a", "label": "Godt humør, god søvn og konsentrasjon, overskudd, frisk og skadefri"}, {"id": "b", "label": "Jevn vektnedgang gjennom sesongen"}, {"id": "c", "label": "At spilleren alltid er sliten etter trening"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000046', 't2-ren-utover-1', '1', 'Hvem gjelder dopingreglene for?', '[{"id": "a", "label": "Bare utøvere på toppnivå"}, {"id": "b", "label": "Bare utøvere over 18 år"}, {"id": "c", "label": "Alle medlemmer av NIF og alle på organisert trening og konkurranser i NIFs regi, uansett nivå"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000047', 't2-ren-utover-2', '1', 'Hva kan være et brudd på dopingreglene?', '[{"id": "a", "label": "Bare en positiv prøve"}, {"id": "b", "label": "Også bruk, å unndra seg kontroll, å manipulere en prøve, å omsette eller besitte, og å true en varsler"}, {"id": "c", "label": "Bare det som skjer i konkurranse"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000048', 't2-ren-utover-3', '1', 'Hva betyr fargene i legemiddelsøket?', '[{"id": "a", "label": "Grønt er tillatt, gult betyr sjekk nærmere, rødt er forbudt"}, {"id": "b", "label": "Grønt er reseptfritt, gult er reseptbelagt, rødt er narkotika"}, {"id": "c", "label": "Grønt er for barn, gult for ungdom, rødt for voksne"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000049', 't2-ren-utover-4', '1', 'Hva stemmer om kosttilskudd og doping?', '[{"id": "a", "label": "Tilskudd kjøpt i norsk butikk er uten risiko"}, {"id": "b", "label": "Treneren har ansvaret hvis spilleren ikke visste om stoffet"}, {"id": "c", "label": "All bruk gir en risiko, og spilleren har alltid ansvaret"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2d00000-0000-0000-0000-000000000050', 't2-ren-utover-5', '1', 'En spiller spør deg om hun bør bruke et kosttilskudd. Hva gjør du?', '[{"id": "a", "label": "Anbefaler det du bruker selv"}, {"id": "b", "label": "Henviser til lege eller ernæringsfysiolog"}, {"id": "c", "label": "Ber henne spørre selgeren i butikken"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a4100000-0000-0000-0000-000000000001', 'ballstart', '1', 'Hva påvirker ballens startretning mest ved et sentrert treff?', '[{"id": "a", "label": "Køllehodets hastighet"}, {"id": "b", "label": "Køllebladets retning i treffet"}, {"id": "c", "label": "Spillerens oppstilling alene"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:20:00+00', '2026-08-20 08:25:00+00'),
  ('a4100000-0000-0000-0000-000000000002', 'draw-path', '1', 'Hvilken kombinasjon kan gi en draw for en høyrehendt spiller?', '[{"id": "a", "label": "Svingbanen går mer mot høyre enn køllebladet peker"}, {"id": "b", "label": "Svingbanen går mer mot venstre enn køllebladet peker"}, {"id": "c", "label": "Kølleblad og svingbane peker alltid helt likt"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:20:00+00', '2026-08-20 08:25:00+00'),
  ('a4100000-0000-0000-0000-000000000003', 'practice-planning-share', '1', 'Hvor stor del av praksiskravet kan registreres som planlegging?', '[{"id": "a", "label": "10 prosent"}, {"id": "b", "label": "15 prosent"}, {"id": "c", "label": "20 prosent"}]', 'c', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:20:00+00', '2026-08-20 08:25:00+00'),
  ('a4100000-0000-0000-0000-000000000004', 'attendance-requirement', '1', 'Hva er minimumskravet til oppmøte i Trenerløypa?', '[{"id": "a", "label": "70 prosent"}, {"id": "b", "label": "80 prosent"}, {"id": "c", "label": "90 prosent"}]', 'b', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:20:00+00', '2026-08-20 08:25:00+00'),
  ('a4100000-0000-0000-0000-000000000005', 'practice-hours', '1', 'Hvor mange praksistimer må være registrert før praksisen kan sendes inn?', '[{"id": "a", "label": "45 timer"}, {"id": "b", "label": "35 timer"}, {"id": "c", "label": "25 timer"}]', 'a', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:20:00+00', '2026-08-20 08:25:00+00')
) as v (id, question_key, version_number, prompt, options, correct_option_id, points, created_by, created_at, published_at)
on conflict do nothing;

-- quiz_definitions: 15 rader
insert into public.quiz_definitions (id, activity_id, revision_number, title, pass_percent, max_attempts, retry_delay_hours, is_published, created_by, created_at, published_at)
select
  v.id::uuid,
  v.activity_id::uuid,
  v.revision_number::integer,
  v.title::text,
  v.pass_percent::smallint,
  v.max_attempts::integer,
  v.retry_delay_hours::integer,
  v.is_published::boolean,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.published_at::timestamp with time zone
from (values
  ('a1e00000-0000-0000-0000-000000000001', 'a1c30000-0000-0000-0000-000000000001', '1', 'Kontrollspørsmål: Trenerrollen', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1c30000-0000-0000-0000-000000000002', '1', 'Kontrollspørsmål: Aldersrelatert trening 1', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1c30000-0000-0000-0000-000000000003', '1', 'Kontrollspørsmål: Ballfluktslovene', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1c30000-0000-0000-0000-000000000004', '1', 'Kontrollspørsmål: Impact', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.387624+00', '2026-12-19 02:00:40.387624+00'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2c30000-0000-0000-0000-000000000001', '1', 'Kontrollspørsmål: D-plane', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2c30000-0000-0000-0000-000000000002', '1', 'Kontrollspørsmål: Svinggeometri', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2c30000-0000-0000-0000-000000000003', '1', 'Kontrollspørsmål: Juniorgolf', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2c30000-0000-0000-0000-000000000004', '1', 'Kontrollspørsmål: Treningslære og kroppen', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2c30000-0000-0000-0000-000000000005', '1', 'Kontrollspørsmål: Trening av egenskapene', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2c30000-0000-0000-0000-000000000006', '1', 'Kontrollspørsmål: Banestrategi', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2c30000-0000-0000-0000-000000000007', '1', 'Kontrollspørsmål: Sunn idrett for trenere', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2c30000-0000-0000-0000-000000000008', '1', 'Kontrollspørsmål: Idrettsernæring 1', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2c30000-0000-0000-0000-000000000009', '1', 'Kontrollspørsmål: Idrettsernæring 2', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2c30000-0000-0000-0000-000000000010', '1', 'Kontrollspørsmål: Ren Utøver', '80', null, '0', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.090234+00', '2026-12-19 02:00:40.090234+00'),
  ('a4000000-0000-0000-0000-000000000001', 'a3200000-0000-0000-0000-000000000006', '1', 'Kunnskapsprøve', '80', null, '24', 'true', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:20:00+00', '2026-08-20 08:25:00+00')
) as v (id, activity_id, revision_number, title, pass_percent, max_attempts, retry_delay_hours, is_published, created_by, created_at, published_at)
on conflict do nothing;

-- quiz_question_links: 75 rader
insert into public.quiz_question_links (quiz_definition_id, question_version_id, sort_order)
select
  v.quiz_definition_id::uuid,
  v.question_version_id::uuid,
  v.sort_order::smallint
from (values
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000001', '1'),
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000002', '2'),
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000003', '3'),
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000004', '4'),
  ('a1e00000-0000-0000-0000-000000000001', 'a1d00000-0000-0000-0000-000000000005', '5'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000006', '1'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000007', '2'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000008', '3'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000009', '4'),
  ('a1e00000-0000-0000-0000-000000000002', 'a1d00000-0000-0000-0000-000000000010', '5'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000011', '1'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000012', '2'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000013', '3'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000014', '4'),
  ('a1e00000-0000-0000-0000-000000000003', 'a1d00000-0000-0000-0000-000000000015', '5'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000016', '1'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000017', '2'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000018', '3'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000019', '4'),
  ('a1e00000-0000-0000-0000-000000000004', 'a1d00000-0000-0000-0000-000000000020', '5'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000001', '1'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000002', '2'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000003', '3'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000004', '4'),
  ('a2e00000-0000-0000-0000-000000000001', 'a2d00000-0000-0000-0000-000000000005', '5'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000006', '1'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000007', '2'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000008', '3'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000009', '4'),
  ('a2e00000-0000-0000-0000-000000000002', 'a2d00000-0000-0000-0000-000000000010', '5'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000011', '1'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000012', '2'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000013', '3'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000014', '4'),
  ('a2e00000-0000-0000-0000-000000000003', 'a2d00000-0000-0000-0000-000000000015', '5'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000016', '1'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000017', '2'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000018', '3'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000019', '4'),
  ('a2e00000-0000-0000-0000-000000000004', 'a2d00000-0000-0000-0000-000000000020', '5'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000021', '1'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000022', '2'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000023', '3'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000024', '4'),
  ('a2e00000-0000-0000-0000-000000000005', 'a2d00000-0000-0000-0000-000000000025', '5'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000026', '1'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000027', '2'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000028', '3'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000029', '4'),
  ('a2e00000-0000-0000-0000-000000000006', 'a2d00000-0000-0000-0000-000000000030', '5'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000031', '1'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000032', '2'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000033', '3'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000034', '4'),
  ('a2e00000-0000-0000-0000-000000000007', 'a2d00000-0000-0000-0000-000000000035', '5'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000036', '1'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000037', '2'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000038', '3'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000039', '4'),
  ('a2e00000-0000-0000-0000-000000000008', 'a2d00000-0000-0000-0000-000000000040', '5'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000041', '1'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000042', '2'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000043', '3'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000044', '4'),
  ('a2e00000-0000-0000-0000-000000000009', 'a2d00000-0000-0000-0000-000000000045', '5'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000046', '1'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000047', '2'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000048', '3'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000049', '4'),
  ('a2e00000-0000-0000-0000-000000000010', 'a2d00000-0000-0000-0000-000000000050', '5'),
  ('a4000000-0000-0000-0000-000000000001', 'a4100000-0000-0000-0000-000000000001', '1'),
  ('a4000000-0000-0000-0000-000000000001', 'a4100000-0000-0000-0000-000000000002', '2'),
  ('a4000000-0000-0000-0000-000000000001', 'a4100000-0000-0000-0000-000000000003', '3'),
  ('a4000000-0000-0000-0000-000000000001', 'a4100000-0000-0000-0000-000000000004', '4'),
  ('a4000000-0000-0000-0000-000000000001', 'a4100000-0000-0000-0000-000000000005', '5')
) as v (quiz_definition_id, question_version_id, sort_order)
on conflict do nothing;

-- assignment_definitions: 7 rader
insert into public.assignment_definitions (activity_id, assessment_scale, default_deadline, instructions, created_by, created_at)
select
  v.activity_id::uuid,
  v.assessment_scale::assignment_assessment_scale,
  v.default_deadline::timestamp with time zone,
  v.instructions::text,
  v.created_by::uuid,
  v.created_at::timestamp with time zone
from (values
  ('a2c40000-0000-0000-0000-000000000002', 'pass_fail', '2026-09-30 21:59:00+00', 'Last opp en video der du presenterer D-plane og svinggeometri. Eksamenen vurderes til godkjent eller ikke godkjent.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.149398+00'),
  ('a2c40000-0000-0000-0000-000000000003', 'pass_fail', '2026-10-15 21:59:00+00', 'Last opp periodeplanen med minst to langsiktige mål over to måneder, laget sammen med utøveren: ett mål for golfferdigheter og ett for livsferdigheter. Eksamenen vurderes til godkjent eller ikke godkjent.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.439488+00'),
  ('a3200000-0000-0000-0000-000000000007', 'pass_fail', '2026-12-20 22:59:00+00', 'Last opp planen for en inkluderende golføkt. Beskriv mål, organisering, tilpasning til utøverne og hvordan du vil evaluere økten.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:30:00+00'),
  ('a3200000-0000-0000-0000-000000000008', 'letter', '2026-11-15 22:59:00+00', 'Analyser en egen treningsøkt: hva var målet, hva skjedde, og hva ville du endret? Vurderes med bokstavkarakter A–F.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:35:00+00'),
  ('a3c40000-0000-0000-0000-000000000001', 'pass_fail', '2027-10-15 21:59:00+00', 'DAT gjennomføres på samling. Kurslæreren registrerer om testen er bestått. Du leverer ingenting her.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.439488+00'),
  ('a3c40000-0000-0000-0000-000000000002', 'pass_fail', '2027-03-01 22:59:00+00', 'Last opp årsplanen du har laget sammen med utøveren etter NGFs årsplanmal.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.439488+00'),
  ('a3c40000-0000-0000-0000-000000000003', 'pass_fail', '2027-11-15 22:59:00+00', 'Last opp referat fra evalueringsmøtet med utøveren, bygd på årsplanen dere har jobbet etter.', 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.439488+00')
) as v (activity_id, assessment_scale, default_deadline, instructions, created_by, created_at)
on conflict do nothing;

-- practice_definitions: 3 rader
insert into public.practice_definitions (activity_id, required_minutes, max_planning_minutes, approval_mode, auto_delay_hours, created_by, created_at, updated_at, electives_required, deadline_on, next_review_on, target_groups)
select
  v.activity_id::uuid,
  v.required_minutes::integer,
  v.max_planning_minutes::integer,
  v.approval_mode::practice_approval_mode,
  v.auto_delay_hours::integer,
  v.created_by::uuid,
  v.created_at::timestamp with time zone,
  v.updated_at::timestamp with time zone,
  v.electives_required::smallint,
  v.deadline_on::date,
  v.next_review_on::date,
  v.target_groups::text[]
from (values
  ('a1c50000-0000-0000-0000-000000000005', '2700', '2700', 'manual_review', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.235212+00', '2026-12-19 02:00:40.235212+00', '2', '2026-11-01', '2027-02-01', '{"Barn (6–12 år)","Juniorer (13–19 år)","Voksne nybegynnere","Viderekomne voksne",Paragolf,"Blandet gruppe"}'),
  ('a2c50000-0000-0000-0000-000000000001', '4500', '4500', 'manual_review', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-12-19 02:00:40.235212+00', '2026-12-19 02:00:40.235212+00', '2', '2026-11-01', '2027-02-01', '{"Egen juniorgruppe","Egen treningsgruppe voksne","Barn (6–12 år)",Jentegruppe,Paragolf,"Blandet gruppe"}'),
  ('a3200000-0000-0000-0000-000000000005', '5400', '5400', 'manual_review', null, 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-20 08:30:00+00', '2026-12-19 02:00:40.439488+00', '3', null, null, '{Prestasjonsgruppe,Juniorelite,Enkeltspiller,"Voksne på ulike nivåer",Trenerteam,Paragolf}')
) as v (activity_id, required_minutes, max_planning_minutes, approval_mode, auto_delay_hours, created_by, created_at, updated_at, electives_required, deadline_on, next_review_on, target_groups)
on conflict do nothing;

-- practice_requirements: 26 rader
insert into public.practice_requirements (id, activity_id, kind, title, description, min_minutes, max_planning_percent, sort_order)
select
  v.id::uuid,
  v.activity_id::uuid,
  v.kind::practice_requirement_kind,
  v.title::text,
  v.description::text,
  v.min_minutes::integer,
  v.max_planning_percent::smallint,
  v.sort_order::integer
from (values
  ('a1f50000-0000-0000-0000-000000000001', 'a1c50000-0000-0000-0000-000000000005', 'mandatory', 'Praksis', 'Minimum 25 timer trening med barn og/eller nybegynnere i en norsk golfklubb. Inntil 20 % kan være planlegging og evaluering. Øktene skal utfordre både på golf og person.', '1500', '20', '1'),
  ('a1f50000-0000-0000-0000-000000000002', 'a1c50000-0000-0000-0000-000000000005', 'mandatory', 'Observert økt', 'Lede én økt observert av trener, veileder eller kontaktperson, med tilbakemelding etter NGFs vurderingsskjema. Lag observasjonsskjema.', null, '20', '2'),
  ('a1f50000-0000-0000-0000-000000000003', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Observere hovedtrener', 'Observere to økter ledet av klubbens PGA-trener.', null, '20', '3'),
  ('a1f50000-0000-0000-0000-000000000004', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Nybegynneropplæring', 'Assistere på et VTG-kurs eller nybegynnerkurs, og selv lede minst én økt i kurset.', null, '20', '4'),
  ('a1f50000-0000-0000-0000-000000000005', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Stjernejakt', 'Planlegge, lede og evaluere 2 dager med stjernejakt for barn.', null, '20', '5'),
  ('a1f50000-0000-0000-0000-000000000006', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Tilpasset økt', 'Tilpasse og lede en økt for en gruppe med særskilte behov: paragolf, voksne nybegynnere eller svært ulikt nivå.', null, '20', '6'),
  ('a1f50000-0000-0000-0000-000000000007', 'a1c50000-0000-0000-0000-000000000005', 'elective', 'Klubbaktivitet', 'Bidra på en banecamp, familiedag eller medlemsaktivitet, og beskrive trenerens rolle i klubben.', null, '20', '7'),
  ('a2f50000-0000-0000-0000-000000000001', 'a2c50000-0000-0000-0000-000000000001', 'mandatory', 'Praksis', 'Minimum 40 timer trening med egen junior- eller treningsgruppe i en norsk golfklubb gjennom sesongen. Inntil 20 % kan være planlegging og evaluering. Øktene skal følge periodeplanen og utfordre spillerne teknisk, taktisk, fysisk og mentalt.', '2400', '20', '1'),
  ('a2f50000-0000-0000-0000-000000000002', 'a2c50000-0000-0000-0000-000000000001', 'mandatory', 'Periodeplan', 'Lage en periodeplan for egen gruppe eller utøver, forankret i klubbens sportslige plan.', null, '20', '2'),
  ('a2f50000-0000-0000-0000-000000000003', 'a2c50000-0000-0000-0000-000000000001', 'mandatory', 'Observert økt', 'Lede to økter med differensiering for ulike nivåer, observert av veileder eller kontaktperson, med tilbakemelding etter NGFs vurderingsskjema og egen selvvurdering.', null, '20', '3'),
  ('a2f50000-0000-0000-0000-000000000004', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Turnering', 'Planlegge, gjennomføre og evaluere en turnering.', null, '20', '4'),
  ('a2f50000-0000-0000-0000-000000000005', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Observere hovedtrener', 'Observere tre økter ledet av klubbens PGA-trener.', null, '20', '5'),
  ('a2f50000-0000-0000-0000-000000000006', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Fysisk trening', 'Lede to golfspesifikke fysiske økter (oppvarming, styrke, mobilitet) med skadeforebyggende fokus.', null, '20', '6'),
  ('a2f50000-0000-0000-0000-000000000007', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Tilpasset trening', 'Planlegge og lede en økt for en gruppe med svært ulikt nivå eller spillere med nedsatt funksjonsevne (paragolf).', null, '20', '7'),
  ('a2f50000-0000-0000-0000-000000000008', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Jenter i golf', 'Planlegge og gjennomføre et tiltak som gjør at jenter trives og blir i golfen, for eksempel en jentegruppe eller jentesamling.', null, '20', '8'),
  ('a2f50000-0000-0000-0000-000000000009', 'a2c50000-0000-0000-0000-000000000001', 'elective', 'Klubbarbeid', 'Delta i juniorkomité eller holde et foreldremøte om gruppas plan og klubbens støtteordninger.', null, '20', '9'),
  ('a3f50000-0000-0000-0000-000000000001', 'a3200000-0000-0000-0000-000000000005', 'mandatory', 'Praksis', 'Minimum 45 timer trening med spillere eller grupper i en norsk golfklubb over to sesonger. Inntil 20 % kan være planlegging, analyse og evaluering. Praksisen skal også omfatte leksjoner for spillere på ulike nivåer.', '2700', '20', '1'),
  ('a3f50000-0000-0000-0000-000000000002', 'a3200000-0000-0000-0000-000000000005', 'mandatory', 'Kapasitetsanalyse', 'Teste og analysere minst én spiller (statistikk, launch monitor, fysiske tester) og lage en kapasitetsanalyse med tiltak.', null, '20', '2'),
  ('a3f50000-0000-0000-0000-000000000003', 'a3200000-0000-0000-0000-000000000005', 'mandatory', 'Årsplan', 'Lage, følge opp og evaluere en periodisert årsplan, teknisk plan og turneringsplan for en spiller eller gruppe.', null, '20', '3'),
  ('a3f50000-0000-0000-0000-000000000004', 'a3200000-0000-0000-0000-000000000005', 'mandatory', 'Leksjonspraksis', 'Gi ti individuelle leksjoner til spillere på ulike nivåer, med leksjonsplan og oppfølging. To av leksjonene observeres av veileder eller hovedtrener.', null, '20', '4'),
  ('a3f50000-0000-0000-0000-000000000005', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Coaching i konkurranse', 'Følge spillere i to turneringer: forberedelse, coaching under og utviklingssamtale etter.', null, '20', '5'),
  ('a3f50000-0000-0000-0000-000000000006', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Observasjon av trener', 'Observere fire leksjoner eller gruppetreninger med en PGA-trener.', null, '20', '6'),
  ('a3f50000-0000-0000-0000-000000000007', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Veilede en trener', 'Observere og veilede en Trener 1- eller Trener 2-deltaker i praksisen, og gi tilbakemelding etter NGFs vurderingsskjema.', null, '20', '7'),
  ('a3f50000-0000-0000-0000-000000000008', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Videreutdanning', 'Videreutdanning i regi av PGA of Norway og NGF, for eksempel trenerkonferansen.', null, '20', '8'),
  ('a3f50000-0000-0000-0000-000000000009', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Future camp / RUM', 'Bidra på en Future camp- eller RUM-samling: forberedelse, gjennomføring og evaluering.', null, '20', '9'),
  ('a3f50000-0000-0000-0000-000000000010', 'a3200000-0000-0000-0000-000000000005', 'elective', 'Treningsleir', 'Arrangere en treningsleir over minst tre dager: forberedelse, gjennomføring og evaluering.', null, '20', '10')
) as v (id, activity_id, kind, title, description, min_minutes, max_planning_percent, sort_order)
on conflict do nothing;

-- course_content_bindings: 3 rader
insert into public.course_content_bindings (course_run_id, content_item_id, content_revision_id, bound_at, bound_by)
select
  v.course_run_id::uuid,
  v.content_item_id::uuid,
  v.content_revision_id::uuid,
  v.bound_at::timestamp with time zone,
  v.bound_by::uuid
from (values
  ('b1030000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'a2100000-0000-0000-0000-000000000001', '2026-08-20 08:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa'),
  ('b1030000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000002', 'a2100000-0000-0000-0000-000000000003', '2026-08-20 08:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa'),
  ('b1030000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000003', 'a2100000-0000-0000-0000-000000000005', '2026-08-20 08:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa')
) as v (course_run_id, content_item_id, content_revision_id, bound_at, bound_by)
on conflict do nothing;

-- course_resource_bindings: 4 rader
insert into public.course_resource_bindings (course_run_id, resource_item_id, resource_revision_id, bound_at, bound_by)
select
  v.course_run_id::uuid,
  v.resource_item_id::uuid,
  v.resource_revision_id::uuid,
  v.bound_at::timestamp with time zone,
  v.bound_by::uuid
from (values
  ('b1030000-0000-0000-0000-000000000001', 'a2200000-0000-0000-0000-000000000001', 'a2400000-0000-0000-0000-000000000001', '2026-08-20 08:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa'),
  ('b1030000-0000-0000-0000-000000000001', 'a2200000-0000-0000-0000-000000000002', 'a2400000-0000-0000-0000-000000000003', '2026-08-20 08:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa'),
  ('b1030000-0000-0000-0000-000000000001', 'a2200000-0000-0000-0000-000000000003', 'a2400000-0000-0000-0000-000000000005', '2026-08-20 08:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa'),
  ('b1030000-0000-0000-0000-000000000001', 'a2200000-0000-0000-0000-000000000004', 'a2400000-0000-0000-0000-000000000007', '2026-08-20 08:00:00+00', 'c0000000-0000-0000-0000-00000000aaaa')
) as v (course_run_id, resource_item_id, resource_revision_id, bound_at, bound_by)
on conflict do nothing;

-- pace_plans: 1 rader
insert into public.pace_plans (id, course_run_id, green_lag, red_lag, version, created_by, created_at)
select
  v.id::uuid,
  v.course_run_id::uuid,
  v.green_lag::integer,
  v.red_lag::integer,
  v.version::integer,
  v.created_by::uuid,
  v.created_at::timestamp with time zone
from (values
  ('a7000000-0000-0000-0000-000000000001', 'b1030000-0000-0000-0000-000000000001', '5', '15', '1', 'c0000000-0000-0000-0000-00000000aaaa', '2026-08-21 07:00:00+00')
) as v (id, course_run_id, green_lag, red_lag, version, created_by, created_at)
on conflict do nothing;

-- pace_milestones: 4 rader
insert into public.pace_milestones (id, plan_id, at, percent)
select
  v.id::uuid,
  v.plan_id::uuid,
  v.at::timestamp with time zone,
  v.percent::integer
from (values
  ('a7100000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', '2026-03-14 23:00:00+00', '15'),
  ('a7100000-0000-0000-0000-000000000002', 'a7000000-0000-0000-0000-000000000001', '2026-05-31 22:00:00+00', '40'),
  ('a7100000-0000-0000-0000-000000000003', 'a7000000-0000-0000-0000-000000000001', '2026-09-30 22:00:00+00', '65'),
  ('a7100000-0000-0000-0000-000000000004', 'a7000000-0000-0000-0000-000000000001', '2027-02-28 23:00:00+00', '100')
) as v (id, plan_id, at, percent)
on conflict do nothing;

-- session_program_items: 13 rader
insert into public.session_program_items (id, course_session_id, day, start_time, end_time, title, note, link_url, resource_item_id, created_at, updated_at)
select
  v.id::uuid,
  v.course_session_id::uuid,
  v.day::date,
  v.start_time::time without time zone,
  v.end_time::time without time zone,
  v.title::text,
  v.note::text,
  v.link_url::text,
  v.resource_item_id::uuid,
  v.created_at::timestamp with time zone,
  v.updated_at::timestamp with time zone
from (values
  ('d7b00000-0000-0000-0001-000000000001', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '09:00:00', '09:30:00', 'Velkommen og presentasjon av kurset', null, null, null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0001-000000000002', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '09:30:00', '11:30:00', 'Trenerrollen', 'Teori i klubbhuset', 'https://trenerloypa.vercel.app/trener-1/pensum/trenerrollen/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0001-000000000003', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '11:30:00', '12:15:00', 'Lunsj', null, null, null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0001-000000000004', 'f1010000-0000-0000-0005-000000000001', '2026-04-24', '12:15:00', '15:00:00', 'Ballfluktslovene i praksis', 'På rangen', 'https://trenerloypa.vercel.app/trener-1/pensum/ballfluktslovene/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0001-000000000005', 'f1010000-0000-0000-0005-000000000001', '2026-04-25', '09:00:00', '12:00:00', 'Impact og treffpunkt', null, 'https://trenerloypa.vercel.app/trener-1/pensum/impact/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0001-000000000006', 'f1010000-0000-0000-0005-000000000001', '2026-04-25', '13:00:00', '16:00:00', 'Aldersrelatert trening', 'Praktisk økt med juniorer fra klubben', 'https://trenerloypa.vercel.app/trener-1/pensum/aldersrelatert-1/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0001-000000000007', 'f1010000-0000-0000-0005-000000000001', '2026-04-26', '09:00:00', '12:00:00', 'Planlegge en treningsøkt', null, null, null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0001-000000000008', 'f1010000-0000-0000-0005-000000000001', '2026-04-26', '12:00:00', '13:00:00', 'Oppsummering og veien videre', 'Praksis i klubb og arbeidskrav', null, null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0002-000000000001', 'f1020000-0000-0000-0000-000000000002', '2026-05-01', '09:00:00', '12:00:00', 'D-plane', 'Teori og videoanalyse', 'https://trenerloypa.vercel.app/trener-2/pensum/d-plane/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0002-000000000002', 'f1020000-0000-0000-0000-000000000002', '2026-05-01', '13:00:00', '16:00:00', 'Svinggeometri på rangen', null, 'https://trenerloypa.vercel.app/trener-2/pensum/svinggeometri/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0002-000000000003', 'f1020000-0000-0000-0000-000000000002', '2026-05-02', '09:00:00', '12:00:00', 'Trening av egenskapene', null, 'https://trenerloypa.vercel.app/trener-2/pensum/trening-av-egenskapene/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0002-000000000004', 'f1020000-0000-0000-0000-000000000002', '2026-05-02', '13:00:00', '16:00:00', 'Banestrategi', 'Ni hull med spillerne', 'https://trenerloypa.vercel.app/trener-2/pensum/banestrategi/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00'),
  ('d7b00000-0000-0000-0002-000000000005', 'f1020000-0000-0000-0000-000000000002', '2026-05-03', '09:00:00', '14:00:00', 'Juniorgolf og oppsummering', null, 'https://trenerloypa.vercel.app/trener-2/pensum/juniorgolf/', null, '2026-12-19 02:00:40.506203+00', '2026-12-19 02:00:40.506203+00')
) as v (id, course_session_id, day, start_time, end_time, title, note, link_url, resource_item_id, created_at, updated_at)
on conflict do nothing;

-- Publiser læringsløpene. Strukturen over kunne bare settes inn i kladd;
-- public.publish_learning_path() krever en innlogget administrator og kan
-- derfor ikke brukes her. Det finnes ingen påmeldte, så det er ingen
-- progresjonsrader å opprette.
update public.learning_paths
set status = 'published', published_by = 'c0000000-0000-0000-0000-00000000aaaa', published_at = '2026-12-19 02:00:40.235212+00'
where id = 'a1a00000-0000-0000-0000-000000000005' and status = 'draft';
update public.learning_paths
set status = 'published', published_by = 'c0000000-0000-0000-0000-00000000aaaa', published_at = '2026-12-19 02:00:40.090234+00'
where id = 'a2a00000-0000-0000-0000-000000000002' and status = 'draft';
update public.learning_paths
set status = 'published', published_by = 'c0000000-0000-0000-0000-00000000aaaa', published_at = '2026-12-19 02:00:28.72375+00'
where id = 'a3000000-0000-0000-0000-000000000001' and status = 'draft';

commit;
