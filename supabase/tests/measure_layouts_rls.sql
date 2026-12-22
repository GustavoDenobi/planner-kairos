-- Teste das policies dos ajustes de compassos (piece_file_measure_layouts), num banco local.
-- Roda tudo numa transação e desfaz no final: não altera o banco.
--
-- Se a migration ainda não foi aplicada localmente, passe -v migration=/tmp/measure_layouts.sql:
--   docker cp supabase/migrations/20261222120000_piece_file_measure_layouts.sql supabase_db_planner-kairos:/tmp/measure_layouts.sql
--   docker cp supabase/tests/measure_layouts_rls.sql supabase_db_planner-kairos:/tmp/measure_layouts_rls.sql
--   docker exec supabase_db_planner-kairos psql -U postgres -q -v migration=/tmp/measure_layouts.sql -f /tmp/measure_layouts_rls.sql
-- No Git Bash, exporte MSYS_NO_PATHCONV=1 antes.

\set ON_ERROR_STOP 1
BEGIN;

\if :{?migration}
\i :migration
\endif

CREATE FUNCTION pg_temp.expect_fail(p_sql TEXT, p_label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'ok  (bloqueado) %: %', p_label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION 'FALHOU: deveria bloquear: %', p_label;
END $$;

CREATE FUNCTION pg_temp.expect_rows(p_sql TEXT, p_expected INT, p_label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE v INT;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS v = ROW_COUNT;
  IF v IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'FALHOU: % (esperado %, veio %)', p_label, p_expected, v;
  END IF;
  RAISE NOTICE 'ok  %', p_label;
END $$;

CREATE FUNCTION pg_temp.act_as(p_user UUID) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::TEXT, true);
END $$;

GRANT EXECUTE ON FUNCTION pg_temp.expect_fail(TEXT, TEXT), pg_temp.expect_rows(TEXT, INT, TEXT), pg_temp.act_as(UUID) TO authenticated, anon;

-- Fixtures: professor e aluno da Turma A (com a obra); "outro" só está na Turma B. -----------
INSERT INTO auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
SELECT ('a0000000-7e58-4000-8000-00000000000' || k)::UUID, '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'ml-' || k || '@t.test', '{"full_name":"Teste"}', now(), now()
FROM unnest(ARRAY['a','b','c','d']) AS k;

INSERT INTO organizations (id, name, slug, plan_id) VALUES
  ('b0000000-7e58-4000-8000-000000000001', 'Org Teste', 'org-teste-measures', (SELECT id FROM plans LIMIT 1)),
  ('b0000000-7e58-4000-8000-000000000002', 'Outra Org', 'org-teste-measures-2', (SELECT id FROM plans LIMIT 1));

INSERT INTO memberships (organization_id, user_id, access_role) VALUES
  ('b0000000-7e58-4000-8000-000000000001', 'a0000000-7e58-4000-8000-00000000000a', 'owner'),
  ('b0000000-7e58-4000-8000-000000000001', 'a0000000-7e58-4000-8000-00000000000b', 'member'),
  ('b0000000-7e58-4000-8000-000000000001', 'a0000000-7e58-4000-8000-00000000000c', 'member'),
  ('b0000000-7e58-4000-8000-000000000001', 'a0000000-7e58-4000-8000-00000000000d', 'member');

SELECT pg_temp.act_as('a0000000-7e58-4000-8000-00000000000a');

INSERT INTO groups (id, organization_id, name, kind) VALUES
  ('c0000000-7e58-4000-8000-000000000001', 'b0000000-7e58-4000-8000-000000000001', 'Turma A', 'class'),
  ('c0000000-7e58-4000-8000-000000000002', 'b0000000-7e58-4000-8000-000000000001', 'Turma B', 'class');
INSERT INTO musicians (id, organization_id, full_name, user_id)
SELECT ('d0000000-7e58-4000-8000-00000000000' || k)::UUID, 'b0000000-7e58-4000-8000-000000000001',
  'Músico ' || k, ('a0000000-7e58-4000-8000-00000000000' || k)::UUID
FROM unnest(ARRAY['b','c','d']) AS k;
INSERT INTO assignments (organization_id, musician_id, group_id, ensemble_role) VALUES
  ('b0000000-7e58-4000-8000-000000000001', 'd0000000-7e58-4000-8000-00000000000b', 'c0000000-7e58-4000-8000-000000000001', 'teacher'),
  ('b0000000-7e58-4000-8000-000000000001', 'd0000000-7e58-4000-8000-00000000000c', 'c0000000-7e58-4000-8000-000000000001', 'member'),
  ('b0000000-7e58-4000-8000-000000000001', 'd0000000-7e58-4000-8000-00000000000d', 'c0000000-7e58-4000-8000-000000000002', 'member');
INSERT INTO pieces (id, organization_id, title, category_id)
VALUES ('e0000000-7e58-4000-8000-000000000001', 'b0000000-7e58-4000-8000-000000000001', 'Método', (SELECT id FROM piece_categories WHERE organization_id = 'b0000000-7e58-4000-8000-000000000001' LIMIT 1));
INSERT INTO piece_groups (organization_id, piece_id, group_id)
VALUES ('b0000000-7e58-4000-8000-000000000001', 'e0000000-7e58-4000-8000-000000000001', 'c0000000-7e58-4000-8000-000000000001');
INSERT INTO piece_files (id, organization_id, piece_id, kind, storage_key, mime_type, original_name, title) VALUES
  ('f0000000-7e58-4000-8000-000000000001', 'b0000000-7e58-4000-8000-000000000001', 'e0000000-7e58-4000-8000-000000000001', 'score', 'x/1.pdf', 'application/pdf', '1.pdf', 'Um'),
  ('f0000000-7e58-4000-8000-000000000002', 'b0000000-7e58-4000-8000-000000000001', 'e0000000-7e58-4000-8000-000000000001', 'score', 'x/2.pdf', 'application/pdf', '2.pdf', 'Dois');
-- A turma vê todas as partituras da obra.
UPDATE groups SET file_access_scope = 'all_files' WHERE id = 'c0000000-7e58-4000-8000-000000000001';

SET LOCAL ROLE authenticated;

-- Aluno não cria ----------------------------------------------------------------------------
SELECT pg_temp.act_as('a0000000-7e58-4000-8000-00000000000c');
SELECT pg_temp.expect_fail($q$INSERT INTO piece_file_measure_layouts (piece_file_id, organization_id, layout)
  VALUES ('f0000000-7e58-4000-8000-000000000001', 'b0000000-7e58-4000-8000-000000000001', '{}')$q$, 'aluno cria ajuste');

-- Professor cria e altera -------------------------------------------------------------------
SELECT pg_temp.act_as('a0000000-7e58-4000-8000-00000000000b');
SELECT pg_temp.expect_rows($q$INSERT INTO piece_file_measure_layouts (piece_file_id, organization_id, layout, revision, updated_by)
  VALUES ('f0000000-7e58-4000-8000-000000000001', 'b0000000-7e58-4000-8000-000000000001', '{"a":1}', 99, 'a0000000-7e58-4000-8000-00000000000a')$q$, 1, 'professor cria');
SELECT pg_temp.expect_rows($q$SELECT 1 FROM piece_file_measure_layouts
  WHERE revision = 1 AND updated_by = 'a0000000-7e58-4000-8000-00000000000b'$q$, 1, 'revisão e autoria vêm do banco');
SELECT pg_temp.expect_rows($q$UPDATE piece_file_measure_layouts SET layout = '{"a":2}' WHERE revision = 1$q$, 1, 'professor altera a revisão que leu');
SELECT pg_temp.expect_rows($q$UPDATE piece_file_measure_layouts SET layout = '{"a":3}' WHERE revision = 1$q$, 0, 'revisão antiga não grava');
SELECT pg_temp.expect_rows($q$UPDATE piece_file_measure_layouts
  SET layout = '{"a":3}', revision = 50, piece_file_id = 'f0000000-7e58-4000-8000-000000000002' WHERE revision = 2$q$, 1, 'tentativa de trocar arquivo e revisão');
SELECT pg_temp.expect_rows($q$SELECT 1 FROM piece_file_measure_layouts
  WHERE revision = 3 AND piece_file_id = 'f0000000-7e58-4000-8000-000000000001'$q$, 1, 'arquivo e revisão não mudam por fora');
SELECT pg_temp.expect_fail($q$UPDATE piece_file_measure_layouts SET layout = '[]'$q$, 'layout que não é objeto');
SELECT pg_temp.expect_fail($q$INSERT INTO piece_file_measure_layouts (piece_file_id, organization_id, layout)
  VALUES ('f0000000-7e58-4000-8000-000000000002', 'b0000000-7e58-4000-8000-000000000002', '{}')$q$, 'organização trocada');
SELECT pg_temp.expect_rows($q$DELETE FROM piece_file_measure_layouts$q$, 0, 'ninguém apaga pela API');

-- Aluno da turma lê e não altera; de outra turma não lê -------------------------------------
SELECT pg_temp.act_as('a0000000-7e58-4000-8000-00000000000c');
SELECT pg_temp.expect_rows($q$SELECT 1 FROM piece_file_measure_layouts$q$, 1, 'aluno lê');
SELECT pg_temp.expect_rows($q$UPDATE piece_file_measure_layouts SET layout = '{}'$q$, 0, 'aluno não altera');
SELECT pg_temp.act_as('a0000000-7e58-4000-8000-00000000000d');
SELECT pg_temp.expect_rows($q$SELECT 1 FROM piece_file_measure_layouts$q$, 0, 'aluno de outra turma não lê');
SELECT pg_temp.act_as('a0000000-7e58-4000-8000-00000000000a');
SELECT pg_temp.expect_rows($q$UPDATE piece_file_measure_layouts SET layout = '{"b":1}'$q$, 1, 'owner altera');

-- Excluir quem ajustou não apaga o ajuste nem muda a revisão ---------------------------------
RESET ROLE;
UPDATE piece_file_measure_layouts SET updated_by = NULL;
SELECT pg_temp.expect_rows($q$SELECT 1 FROM piece_file_measure_layouts WHERE revision = 4 AND updated_by IS NULL$q$, 1, 'autoria limpa sem nova revisão');

ROLLBACK;
\echo 'Tudo certo.'
