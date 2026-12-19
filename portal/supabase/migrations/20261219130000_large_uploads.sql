-- Store innleveringer (video på Trener 2 og 3) lastes opp direkte fra
-- nettleseren til lagringen, i biter som kan gjenopptas. Serveren tar ikke
-- lenger imot selve fila, og kan derfor ikke regne ut SHA-256 på forhånd.

alter table public.media_assets
  drop constraint media_assets_mime_type_allowed;

alter table public.media_assets
  add constraint media_assets_mime_type_allowed check (
    mime_type in (
      'application/pdf',
      'application/msword',
      'application/vnd.ms-excel',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png',
      'video/mp4',
      -- Video rett fra iPhone (.mov).
      'video/quicktime',
      'text/vtt'
    )
  );

alter table public.media_assets
  drop constraint media_assets_byte_size_range;

alter table public.media_assets
  add constraint media_assets_byte_size_range
  check (byte_size > 0 and byte_size <= 1073741824);

alter table public.media_assets
  alter column sha256 drop not null;

update storage.buckets
set
  file_size_limit = 1073741824,
  allowed_mime_types = array[
    'application/pdf',
    'application/msword',
    'application/vnd.ms-excel',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png',
    'video/mp4',
    'video/quicktime',
    'text/vtt'
  ]::text[]
where id = 'learning-resources';

-- En innlogget bruker kan bare legge filer i sin egen innleveringsmappe.
-- Fila blir ikke synlig for noen før serveren har kontrollert den og
-- knyttet den til en innlevering (lesing styres av media_assets-RLS).
create policy learning_resources_own_assignment_upload
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'learning-resources'
  and (storage.foldername(name))[1] = 'assignments'
  and (storage.foldername(name))[2] = (select private.current_profile_id())::text
);
