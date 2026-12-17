-- UU-01 / R1 / R2 / P1: tre hull som til sammen gjorde tekstingskravet
-- umulig å innfri ende-til-ende:
--
-- 1) media_assets-RLS dekket bare assets referert fra resource_revisions
--    (og innleveringsvedlegg). Fagvideo og VTT referert fra publiserte
--    INNHOLDSdokumenter var usynlige for studenter — /resources/<id> ga 404.
-- 2) storage.objects hadde ingen select-policy for redaktøropplastede
--    learning-resources-objekter, så createSignedUrl feilet for ALLE roller
--    på ikke-demo-stier. Maskert lokalt av demo/-stiene.
-- 3) Publiseringsporten fantes KUN som et if i server-actionen, mens
--    publish_content/publish_content_and_rebind (grant execute to
--    authenticated) flipper kladden til published uten noen validering.
--    En rå RPC-kall kunne publisere en obligatorisk utekstet video.

-- 1) Assets referert fra et publisert innholdsdokument studenten kan se.
--    content_revisions har egen RLS (kursbinding/rolle), som gjelder i
--    subspørringen — tilgangen arver dermed nøyaktig innholds-scopet.
create policy media_assets_content_scoped_select
on public.media_assets
for select
to authenticated
using (
  scan_status = 'clean'
  and exists (
    select 1
    from public.content_revisions as revision
    where revision.status = 'published'
      and jsonb_path_exists(
        revision.document,
        '$.blocks[*].** ? (@ == $asset_id)'::jsonpath,
        jsonb_build_object('asset_id', media_assets.id::text)
      )
  )
);

-- 2) Storage-lesing delegeres til media_assets-RLS: kan brukeren SELECT'e
--    asset-raden, kan hen også signere/lese objektet. Én kilde til sannhet
--    i stedet for å duplisere kurs-scoping i storage-policyer.
create policy learning_resources_media_storage_select
on storage.objects
for select
to authenticated
using (
  bucket_id = 'learning-resources'
  and exists (
    select 1
    from public.media_assets as asset
    where asset.storage_path = storage.objects.name
  )
);

-- 3) Publiseringsport i databasen. Håndhever UU-01-invarianten uansett vei
--    inn (server-action, rå RPC, SQL): en publisert revisjon kan aldri
--    inneholde en obligatorisk video uten reell teksting. Zod-schemaet gir
--    fortsatt de presise redaktørmeldingene; dette er siste skanse.
create or replace function private.assert_content_document_publishable(
  doc jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  block jsonb;
  provider text;
  is_required boolean;
  has_audio boolean;
  captions_id text;
begin
  if doc is null or jsonb_typeof(doc -> 'blocks') <> 'array' then
    raise exception using errcode = 'P0001',
      message = 'CONTENT_PUBLISH_BLOCKED: dokumentet mangler blokkliste';
  end if;

  for block in select value from jsonb_array_elements(doc -> 'blocks')
  loop
    if coalesce(block ->> 'type', '') <> 'video' then
      continue;
    end if;

    provider := coalesce(block ->> 'provider', '');
    is_required := coalesce((block ->> 'required')::boolean, false);
    -- Uvurdert video behandles som om den har lyd — den trygge antakelsen.
    has_audio := coalesce((block ->> 'hasAudio')::boolean, true);
    captions_id := block ->> 'captionsAssetId';

    if provider = 'uploaded' and coalesce(block ->> 'assetId', '') = '' then
      raise exception using errcode = 'P0001',
        message =
          'CONTENT_PUBLISH_BLOCKED: opplastet video mangler mediefil';
    end if;

    -- Teksting må være en faktisk, ren VTT-fil — ikke bare en UUID med
    -- riktig format (P1: en kurs-PDF eller oppdiktet id passerte porten).
    if captions_id is not null and not exists (
      select 1
      from public.media_assets
      where id = captions_id::uuid
        and mime_type = 'text/vtt'
        and scan_status = 'clean'
    ) then
      raise exception using errcode = 'P0001',
        message =
          'CONTENT_PUBLISH_BLOCKED: teksting peker ikke på en ren VTT-fil';
    end if;

    if is_required and has_audio then
      if provider = 'uploaded' and captions_id is null then
        raise exception using errcode = 'P0001',
          message =
            'CONTENT_PUBLISH_BLOCKED: obligatorisk video mangler teksting';
      end if;
      if provider <> 'uploaded'
        and coalesce(
          (block ->> 'captionsConfirmedAtProvider')::boolean, false
        ) is distinct from true
      then
        raise exception using errcode = 'P0001',
          message = 'CONTENT_PUBLISH_BLOCKED: ekstern obligatorisk video '
            || 'mangler bekreftet teksting hos leverandøren';
      end if;
    end if;

    if is_required and not has_audio
      and char_length(btrim(coalesce(block ->> 'transcript', ''))) < 20
    then
      raise exception using errcode = 'P0001',
        message = 'CONTENT_PUBLISH_BLOCKED: lydløs obligatorisk video '
          || 'mangler tekstalternativ';
    end if;
  end loop;
end;
$$;

create or replace function private.content_revisions_publish_gate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' then
    perform private.assert_content_document_publishable(new.document);
  end if;
  return new;
end;
$$;

drop trigger if exists content_revisions_publish_gate
  on public.content_revisions;
create trigger content_revisions_publish_gate
before insert or update on public.content_revisions
for each row execute function private.content_revisions_publish_gate();

revoke all on function private.assert_content_document_publishable(jsonb)
  from public, anon, authenticated;
revoke all on function private.content_revisions_publish_gate()
  from public, anon, authenticated;
