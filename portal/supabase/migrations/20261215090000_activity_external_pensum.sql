-- Pensum lages utenfor portalen (Trenerløypa) og lenkes inn per tema.
-- En leksjon peker derfor enten på portalens eget innhold (content_item_id)
-- eller på en ekstern pensumside (external_url), aldri begge.

alter table public.activities
  add column external_url text
    constraint activities_external_url_https
    check (
      external_url is null
      or (
        external_url ~ '^https://[^[:space:]]+$'
        and char_length(external_url) <= 500
      )
    ),
  add column learning_objectives text[] not null default '{}'::text[];

alter table public.activities
  drop constraint activities_content_mode_consistent;

alter table public.activities
  add constraint activities_content_mode_consistent check (
    (
      activity_type = 'lesson'
      and num_nonnulls(content_item_id, external_url) = 1
      and completion_mode in ('manual', 'reach_end')
    )
    or (
      activity_type = 'quiz'
      and completion_mode = 'quiz_pass'
      and external_url is null
    )
    or (
      activity_type = 'knowledge_test'
      and completion_mode = 'quiz_pass'
      and external_url is null
    )
    or (
      activity_type = 'assignment'
      and completion_mode = 'submission_approved'
      and external_url is null
    )
    or (
      activity_type = 'practice'
      and completion_mode = 'practice_approved'
      and external_url is null
    )
    or (
      activity_type = 'attendance'
      and completion_mode = 'attendance_met'
      and external_url is null
    )
  );
