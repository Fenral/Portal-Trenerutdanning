-- UU-01: lagringsbøtta for læringsressurser tillot bare dokumenttyper
-- (20261005090000_assignments.sql), mens media_assets etter 20261118090000
-- tillater video/mp4 og text/vtt. Dermed kunne verken fagvideo eller
-- teksting (WebVTT) faktisk lastes opp — tekstingskravet var uoppnåelig.
-- Bøtta utvides her til å speile media_assets-typene, inkludert bildetypene
-- som innholdsblokkene (image) allerede forutsetter.

update storage.buckets
set allowed_mime_types = array[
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
  -- Teksting (WebVTT) til opplastet fagvideo.
  'text/vtt'
]::text[]
where id = 'learning-resources';
