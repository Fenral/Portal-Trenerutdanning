-- Trener 2 · 2026: hvilken samling hvert tema skal være lest før.
--   Golfteknikk              før samling 1
--   Spilleren og treningen   før samling 2
--   Banen                    før samling 3
--   Helse og verdier, Arbeidskrav: når som helst (null)
-- Bestilt av Sivert 2026-12-16 (versjon 2, «Samlingsruta»).
--
-- KUN FOR DEMODATABASEN. Et publisert læringsløp er låst (triggeren
-- require_draft_learning_structure), så løpet settes kort til kladd i samme
-- transaksjon. I ekte drift settes dette før løpet publiseres.
-- Krever migrasjonen 20261216090000_module_before_session.sql.
-- Trygg å kjøre flere ganger.

do $$
declare
  path_id constant uuid := 'a2a00000-0000-0000-0000-000000000002';
  original_published_by uuid;
  original_published_at timestamptz;
begin
  select published_by, published_at
  into original_published_by, original_published_at
  from public.learning_paths
  where id = path_id and status = 'published';

  if original_published_at is null then
    raise exception 'Trener 2-løpet % er ikke publisert', path_id;
  end if;

  update public.learning_paths
  set status = 'draft', published_by = null, published_at = null
  where id = path_id;

  update public.modules
  set before_session_number = case id
    when 'a2b10000-0000-0000-0000-000000000001'::uuid then 1
    when 'a2b10000-0000-0000-0000-000000000002'::uuid then 2
    when 'a2b10000-0000-0000-0000-000000000003'::uuid then 3
    else null
  end
  where learning_path_id = path_id;

  update public.learning_paths
  set status = 'published',
      published_by = original_published_by,
      published_at = original_published_at
  where id = path_id;
end;
$$;
