-- UU-01: teksting må kunne lagres som mediefil.
--
-- media_assets tillot ikke text/vtt, så en captionsAssetId kunne peke på noe
-- som umulig kunne være en tekstingsfil. Regelen om teksting var dermed
-- uoppnåelig i praksis for opplastet video.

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
      -- Teksting (WebVTT). Uten denne kan ingen obligatorisk video tekstes.
      'text/vtt'
    )
  );
