#!/usr/bin/env python3
"""Lager innhold.sql fra en lokal demodatabase.

Bruk (fra portal/):

    pnpm supabase db reset                      # migrasjoner + seed.sql
    # ... kjør filene i supabase/demo/ i rekkefølgen fra scripts/lokal-db.ps1
    python3 supabase/production/generer-innhold.py > supabase/production/innhold.sql

Skriptet leser bare. Det henter de tre malkursene med alt et læringsløp
trenger, bytter hver personreferanse til systemprofilen og skriver vanlige
insert-setninger i fremmednøkkelrekkefølge. Ingen persontabeller leses.

Krever psql. Databasen velges med PGURL (standard: lokal Supabase).
"""

import json
import os
import subprocess
import sys

PGURL = os.environ.get(
    "PGURL", "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
)

SYSTEMPROFIL = "c0000000-0000-0000-0000-00000000aaaa"
SYSTEMNAVN = "Trenerutdanning (system)"
SYSTEMEPOST = "system@trenerutdanning.invalid"

# Kursene som bærer læringsløpet for hvert nivå i demodataene.
MALKURS = {
    "b1010000-0000-0000-0000-000000000005": {
        "title": "Trener 1 · mal",
        # Trener 1 krever et stedsnavn (se features/courses/schema.ts).
        "location_name": "Malkurs",
    },
    "b1020000-0000-0000-0000-000000000001": {"title": "Trener 2 · mal"},
    "b1030000-0000-0000-0000-000000000001": {"title": "Trener 3 · mal"},
}

# Eksempelinnhold på Trener 3 som bare hører til demoen: leksjoner,
# kunnskapsprøve og innleveringer som ikke står i studieplanen, og temaene som
# bare har slikt innhold. Filene og ressursene deres (demo/…) følger med ut.
EKSEMPLER = [f"a3200000-0000-0000-0000-{n:012d}" for n in (1, 2, 3, 4, 6, 7, 8)]
EKSEMPELTEMAER = [f"a3100000-0000-0000-0000-{n:012d}" for n in (1, 2, 4, 5, 6)]


def idliste(ider):
    return "(" + ",".join(f"'{i}'::uuid" for i in ider) + ")"


KURS = "(" + ",".join(f"'{k}'::uuid" for k in MALKURS) + ")"
LOP = f"(select id from public.learning_paths where course_run_id in {KURS} and status = 'published')"
AKTIVITETER = f"(select id from public.activities where learning_path_id in {LOP} and id not in {idliste(EKSEMPLER)})"
# Innhold som bare eksemplene bruker.
EKSEMPELINNHOLD = f"""(
  select content_item_id from public.activities
  where id in {idliste(EKSEMPLER)} and content_item_id is not null
)"""
# Ressurser med plassholderfil (demo/…) eller eksempelinnhold.
EKSEMPELRESSURSER = f"""(
  select id from public.resource_items where content_item_id in {EKSEMPELINNHOLD}
  union
  select revisjon.resource_item_id
  from public.resource_revisions as revisjon
  join public.media_assets as medie on medie.id = revisjon.media_asset_id
  where medie.storage_path like 'demo/%'
)"""
SAMLINGER = f"(select id from public.course_sessions where course_run_id in {KURS})"
INNHOLD = f"""(
  select content_item_id from public.course_content_bindings
  where course_run_id in {KURS} and content_item_id not in {EKSEMPELINNHOLD}
  union
  select content_item_id from public.activities
  where id in {AKTIVITETER} and content_item_id is not null
)"""
RESSURSER = f"""(
  select id from public.resource_items
  where id not in {EKSEMPELRESSURSER} and (
    content_item_id in {INNHOLD}
    or course_run_id in {KURS}
    or course_session_id in {SAMLINGER}
    or id in (
      select resource_item_id from public.course_resource_bindings where course_run_id in {KURS}
    )
  )
)"""
QUIZER = f"(select id from public.quiz_definitions where activity_id in {AKTIVITETER})"
# Mediefiler: de ressursene peker på, og de leksjonene viser (video/teksting).
MEDIER = f"""(
  select media_asset_id from public.resource_revisions where resource_item_id in {RESSURSER}
  union
  select (blokk ->> felt)::uuid
  from public.content_revisions as revisjon,
       jsonb_array_elements(revisjon.document -> 'blocks') as blokk,
       unnest(array['assetId', 'captionsAssetId']) as felt
  where revisjon.content_item_id in {INNHOLD}
    and blokk ->> felt is not null
)"""

# (tabell, where-vilkår, sortering, vakt). Rekkefølgen følger fremmednøklene.
# «vakt» = raden settes bare inn mens læringsløpet er kladd; publiserte løp
# er låst av private.require_draft_learning_structure().
TABELLER = [
    ("course_templates", "true", "level", False),
    ("course_runs", f"id in {KURS}", "id", False),
    ("course_sessions", f"course_run_id in {KURS}", "course_run_id, sort_order", False),
    ("media_assets", f"id in {MEDIER}", "id", False),
    ("content_items", f"id in {INNHOLD}", "id", False),
    ("content_revisions", f"content_item_id in {INNHOLD}", "content_item_id, revision_number", False),
    ("resource_items", f"id in {RESSURSER}", "id", False),
    ("resource_revisions", f"resource_item_id in {RESSURSER}", "resource_item_id, revision_number", False),
    ("learning_paths", f"id in {LOP}", "course_run_id", False),
    ("modules", f"learning_path_id in {LOP} and id not in {idliste(EKSEMPELTEMAER)}", "learning_path_id, sort_order", True),
    ("activities", f"id in {AKTIVITETER}", "learning_path_id, module_id, sort_order", True),
    ("activity_prerequisites", f"activity_id in {AKTIVITETER} and prerequisite_activity_id in {AKTIVITETER}", "learning_path_id, activity_id, prerequisite_activity_id", True),
    ("question_versions", f"id in (select question_version_id from public.quiz_question_links where quiz_definition_id in {QUIZER})", "id", False),
    ("quiz_definitions", f"id in {QUIZER}", "id", False),
    ("quiz_question_links", f"quiz_definition_id in {QUIZER}", "quiz_definition_id, sort_order", False),
    ("assignment_definitions", f"activity_id in {AKTIVITETER}", "activity_id", False),
    ("practice_definitions", f"activity_id in {AKTIVITETER}", "activity_id", False),
    ("practice_requirements", f"activity_id in {AKTIVITETER}", "activity_id, sort_order, id", False),
    ("course_content_bindings", f"course_run_id in {KURS} and content_item_id in {INNHOLD}", "course_run_id, content_item_id", False),
    ("course_resource_bindings", f"course_run_id in {KURS} and resource_item_id in {RESSURSER}", "course_run_id, resource_item_id", False),
    ("pace_plans", f"course_run_id in {KURS}", "id", False),
    ("pace_milestones", f"plan_id in (select id from public.pace_plans where course_run_id in {KURS})", "plan_id, at", False),
    ("session_program_items", f"course_session_id in {SAMLINGER}", "course_session_id, day, start_time, id", False),
]


def sporring(sql: str) -> str:
    return subprocess.run(
        ["psql", PGURL, "-X", "-At", "-v", "ON_ERROR_STOP=1", "-c", sql],
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()


def kolonner(tabell: str):
    rader = json.loads(
        sporring(
            f"""
            select json_agg(json_build_array(a.attname, format_type(a.atttypid, a.atttypmod),
              exists (
                select 1 from pg_constraint c
                where c.contype = 'f' and c.conrelid = a.attrelid
                  and c.confrelid = 'public.profiles'::regclass
                  and c.conkey = array[a.attnum]
              )) order by a.attnum)
            from pg_attribute a
            where a.attrelid = 'public.{tabell}'::regclass
              and a.attnum > 0 and not a.attisdropped
              and a.attgenerated = '' and a.attidentity = ''
            """
        )
    )
    return [(navn, type_, bool(person)) for navn, type_, person in rader]


def bokstavelig(verdi):
    if verdi is None:
        return "null"
    return "'" + verdi.replace("'", "''") + "'"


def skriv_tabell(ut, tabell, vilkar, sortering, vakt):
    kol = kolonner(tabell)
    utvalg = ", ".join(f'"{navn}"::text' for navn, _, _ in kol)
    rader = json.loads(
        sporring(
            f"select coalesce(json_agg(json_build_array({utvalg}) order by {sortering}), '[]') "
            f"from public.{tabell} where {vilkar}"
        )
    )
    ut.append(f"-- {tabell}: {len(rader)} rader")
    if not rader:
        ut.append("")
        return 0

    navn = [n for n, _, _ in kol]
    for rad in rader:
        for i, (kolonne, _, person) in enumerate(kol):
            if person and rad[i] is not None:
                rad[i] = SYSTEMPROFIL
        if tabell == "course_runs":
            for felt, verdi in MALKURS[rad[navn.index("id")]].items():
                rad[navn.index(felt)] = verdi
        if tabell == "learning_paths":
            # Settes inn som kladd; publiseres nederst i filen.
            rad[navn.index("status")] = "draft"
            rad[navn.index("published_by")] = None
            rad[navn.index("published_at")] = None

    liste = ", ".join(navn)
    typet = ",\n  ".join(f"v.{n}::{t}" for n, t, _ in kol)
    verdier = ",\n".join(
        "  (" + ", ".join(bokstavelig(v) for v in rad) + ")" for rad in rader
    )
    ut.append(f"insert into public.{tabell} ({liste})")
    ut.append(f"select\n  {typet}")
    ut.append(f"from (values\n{verdier}\n) as v ({liste})")
    if vakt:
        ut.append(
            "where exists (\n"
            "  select 1 from public.learning_paths as lop\n"
            "  where lop.id = v.learning_path_id::uuid and lop.status = 'draft'\n"
            ")"
        )
    ut.append("on conflict do nothing;")
    ut.append("")
    return len(rader)


def main():
    publisert = json.loads(
        sporring(
            f"select coalesce(json_agg(json_build_array(id::text, published_at::text) order by course_run_id), '[]') "
            f"from public.learning_paths where id in {LOP}"
        )
    )
    if len(publisert) != len(MALKURS):
        sys.exit(f"Forventet {len(MALKURS)} publiserte læringsløp, fant {len(publisert)}.")

    ut = []
    ut.append(
        f"""-- Innhold for en ny, tom produksjonsdatabase: kursmaler, ett malkurs per
-- nivå med publisert læringsløp, og én systemprofil. Ingen personer.
--
-- GENERERT FIL – ikke rediger for hånd. Laget av generer-innhold.py fra den
-- lokale demodatabasen (supabase db reset = migrasjoner + seed.sql, deretter
-- filene i supabase/demo/ i rekkefølgen fra scripts/lokal-db.ps1):
--
--   python3 supabase/production/generer-innhold.py > supabase/production/innhold.sql
--
-- Hver referanse til en person (created_by, published_by, bound_by,
-- uploaded_by) er byttet til systemprofilen {SYSTEMPROFIL}.
--
-- Kjøres som rollen postgres på en database der alle migrasjonene er kjørt og
-- seed.sql IKKE er kjørt. Trygg å kjøre flere ganger: rader som finnes fra før
-- blir stående urørt (on conflict do nothing), og moduler/aktiviteter legges
-- bare inn mens læringsløpet fortsatt er kladd.

begin;

-- Systemprofilen eier malinnholdet. Den har ingen innlogging og ingen roller.
insert into public.profiles (id, display_name, normalized_email)
values ('{SYSTEMPROFIL}', '{SYSTEMNAVN}', '{SYSTEMEPOST}')
on conflict do nothing;
"""
    )

    antall = {}
    for tabell, vilkar, sortering, vakt in TABELLER:
        antall[tabell] = skriv_tabell(ut, tabell, vilkar, sortering, vakt)

    ut.append(
        "-- Publiser læringsløpene. Strukturen over kunne bare settes inn i kladd;\n"
        "-- public.publish_learning_path() krever en innlogget administrator og kan\n"
        "-- derfor ikke brukes her. Det finnes ingen påmeldte, så det er ingen\n"
        "-- progresjonsrader å opprette."
    )
    for lop_id, tidspunkt in publisert:
        ut.append(
            "update public.learning_paths\n"
            f"set status = 'published', published_by = '{SYSTEMPROFIL}', published_at = '{tidspunkt}'\n"
            f"where id = '{lop_id}' and status = 'draft';"
        )
    ut.append("")
    ut.append("commit;")

    sys.stdout.write("\n".join(ut) + "\n")
    sys.stderr.write(
        "Rader: " + ", ".join(f"{t}={n}" for t, n in antall.items()) + "\n"
    )


if __name__ == "__main__":
    main()
