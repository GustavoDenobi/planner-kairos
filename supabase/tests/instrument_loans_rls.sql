-- Teste de instrumentos e empréstimos (instrument_*), num banco local com a migration
-- 20261204130000_instrument_loans aplicada. Roda numa transação e desfaz no final.
--
--   docker cp supabase/tests/instrument_loans_rls.sql supabase_db_planner-kairos:/tmp/instrument_loans_rls.sql
--   docker exec supabase_db_planner-kairos psql -U postgres -q -f /tmp/instrument_loans_rls.sql
-- No Git Bash, exporte MSYS_NO_PATHCONV=1 antes.

\set ON_ERROR_STOP 1
BEGIN;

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

CREATE FUNCTION pg_temp.expect_count(p_sql TEXT, p_expected INT, p_label TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE v INT;
BEGIN
  EXECUTE p_sql INTO v;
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

GRANT EXECUTE ON FUNCTION pg_temp.expect_fail(TEXT, TEXT), pg_temp.expect_count(TEXT, INT, TEXT), pg_temp.act_as(UUID) TO authenticated;

-- Fixtures ------------------------------------------------------------------
INSERT INTO auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
VALUES
  ('a1000000-7e57-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-inst@t.test', '{"full_name":"Admin"}', now(), now()),
  ('a1000000-7e57-4000-8000-00000000000c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'musico-inst@t.test', '{"full_name":"Ana Músico"}', now(), now()),
  ('a1000000-7e57-4000-8000-00000000000d', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'outro-inst@t.test', '{"full_name":"Outro"}', now(), now());

INSERT INTO organizations (id, name, slug, plan_id)
VALUES ('b1000000-7e57-4000-8000-000000000001', 'Orquestra Teste', 'org-teste-instrumentos', (SELECT id FROM plans LIMIT 1));

INSERT INTO memberships (organization_id, user_id, access_role) VALUES
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000a', 'owner'),
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000c', 'member'),
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000d', 'member');

SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');

INSERT INTO musicians (id, organization_id, full_name, user_id) VALUES
  ('d1000000-7e57-4000-8000-00000000000c', 'b1000000-7e57-4000-8000-000000000001', 'Ana Músico', 'a1000000-7e57-4000-8000-00000000000c'),
  ('d1000000-7e57-4000-8000-00000000000d', 'b1000000-7e57-4000-8000-000000000001', 'Outro', 'a1000000-7e57-4000-8000-00000000000d'),
  ('d1000000-7e57-4000-8000-00000000000e', 'b1000000-7e57-4000-8000-000000000001', 'Sem Login', NULL);

-- Admin ---------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');

INSERT INTO instruments (id, organization_id, name, asset_tag, brand, size, estimated_value, condition)
VALUES
  ('e1000000-7e57-4000-8000-000000000001', 'b1000000-7e57-4000-8000-000000000001', '  Violino ', ' V-001 ', 'Eagle', '4/4', 1500, 'good'),
  ('e1000000-7e57-4000-8000-000000000002', 'b1000000-7e57-4000-8000-000000000001', 'Trompete', 'T-001', NULL, NULL, NULL, 'excellent');

SELECT pg_temp.expect_count($q$SELECT count(*) FROM instruments WHERE name = 'Violino' AND asset_tag = 'V-001'$q$, 1,
  'nome e patrimônio normalizados');
SELECT pg_temp.expect_fail($q$INSERT INTO instruments (organization_id, name, asset_tag)
  VALUES ('b1000000-7e57-4000-8000-000000000001', 'Outro violino', 'v-001')$q$, 'patrimônio repetido (sem diferenciar maiúsculas)');

SELECT pg_temp.expect_fail($q$INSERT INTO instrument_loans (organization_id, instrument_id, musician_id, musician_name_snapshot, checkout_condition, term_title, term_markdown, term_version)
  VALUES ('b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000c', 'x', 'good', 't', 'm', 1)$q$,
  'admin não insere empréstimo direto (só RPC)');

SELECT create_instrument_loan('e1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000c', current_date + 30, 'Com estojo') AS loan_id \gset

SELECT pg_temp.expect_count($q$SELECT count(*) FROM instrument_loans
  WHERE status = 'pending_acceptance' AND term_markdown LIKE '%Ana Músico%' AND term_markdown LIKE '%R$ 1.500,00%'
    AND term_markdown LIKE '%V-001%' AND term_markdown NOT LIKE '%{{%' AND term_version = 0$q$, 1,
  'empréstimo criado com termo padrão renderizado');

SELECT pg_temp.expect_fail($q$SELECT create_instrument_loan('e1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000d', NULL, NULL)$q$,
  'instrumento já reservado não vai para outro músico');
SELECT pg_temp.expect_fail($q$UPDATE instruments SET status = 'maintenance' WHERE id = 'e1000000-7e57-4000-8000-000000000001'$q$,
  'instrumento com empréstimo aberto não vai para manutenção');
SELECT pg_temp.expect_fail($q$DELETE FROM instruments WHERE id = 'e1000000-7e57-4000-8000-000000000001'$q$,
  'instrumento com histórico não é excluído');
SELECT pg_temp.expect_fail($q$DELETE FROM musicians WHERE id = 'd1000000-7e57-4000-8000-00000000000c'$q$,
  'músico com empréstimo aberto não é excluído');
SELECT pg_temp.expect_fail(format($q$SELECT return_instrument_loan(%L, 'good', NULL, false)$q$, :'loan_id'),
  'não devolve antes do aceite');

-- Outro membro --------------------------------------------------------------
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000d');
SELECT pg_temp.expect_count('SELECT count(*) FROM instruments', 0, 'outro membro não vê o acervo');
SELECT pg_temp.expect_count('SELECT count(*) FROM instrument_loans', 0, 'outro membro não vê empréstimos alheios');
SELECT pg_temp.expect_fail(format('SELECT accept_instrument_loan(%L)', :'loan_id'), 'outro membro não aceita por ele');
SELECT pg_temp.expect_fail($q$INSERT INTO instruments (organization_id, name) VALUES ('b1000000-7e57-4000-8000-000000000001', 'x')$q$,
  'membro não cadastra instrumento');
SELECT pg_temp.expect_fail($q$SELECT create_instrument_loan('e1000000-7e57-4000-8000-000000000002', 'd1000000-7e57-4000-8000-00000000000d', NULL, NULL)$q$,
  'membro não cria empréstimo');

-- Músico que recebe ---------------------------------------------------------
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000c');
SELECT pg_temp.expect_count('SELECT count(*) FROM instrument_loans', 1, 'músico vê o próprio empréstimo');
SELECT pg_temp.expect_count('SELECT count(*) FROM instruments', 1, 'músico vê só o instrumento emprestado a ele');
SELECT accept_instrument_loan(:'loan_id');
SELECT pg_temp.expect_count($q$SELECT count(*) FROM instrument_loans WHERE status = 'active' AND activated_at IS NOT NULL$q$, 1,
  'aceite ativa o empréstimo');
SELECT pg_temp.expect_count($q$SELECT count(*) FROM instrument_loan_acceptances a
  JOIN instrument_loans l ON l.id = a.loan_id
  WHERE a.method = 'digital' AND a.term_hash = instrument_loan_term_hash(l.term_title, l.term_markdown)$q$, 1,
  'aceite guarda hash do termo');
SELECT pg_temp.expect_fail(format('SELECT accept_instrument_loan(%L)', :'loan_id'), 'aceite não se repete');
SELECT pg_temp.expect_count($q$WITH u AS (UPDATE instrument_loan_acceptances SET signer_name = 'x' RETURNING 1) SELECT count(*) FROM u$q$, 0,
  'aceite é imutável para o músico');

-- Admin: termo próprio, aceite presencial, devolução --------------------------
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');
SELECT pg_temp.expect_count($q$SELECT save_instrument_loan_terms('b1000000-7e57-4000-8000-000000000001', 'Termo', 'Eu, {{musico}}, recebo {{instrumento}}.')$q$, 1,
  'termo próprio salvo na versão 1');
SELECT pg_temp.expect_count($q$SELECT save_instrument_loan_terms('b1000000-7e57-4000-8000-000000000001', 'Termo', 'Eu, {{musico}}, recebo {{instrumento}}.')$q$, 1,
  'salvar sem mudança não sobe a versão');

SELECT create_instrument_loan('e1000000-7e57-4000-8000-000000000002', 'd1000000-7e57-4000-8000-00000000000e', NULL, NULL) AS loan2 \gset
SELECT pg_temp.expect_count(format($q$SELECT count(*) FROM instrument_loans WHERE id = %L AND term_markdown = 'Eu, Sem Login, recebo Trompete.' AND term_version = 1$q$, :'loan2'), 1,
  'termo próprio renderizado');
SELECT register_in_person_instrument_loan_acceptance(:'loan2', 'Maria (mãe)');
SELECT pg_temp.expect_count(format($q$SELECT count(*) FROM instrument_loan_acceptances WHERE loan_id = %L AND method = 'in_person' AND registered_by IS NOT NULL$q$, :'loan2'), 1,
  'aceite presencial registrado');

SELECT return_instrument_loan(:'loan_id', 'needs_repair', 'Cavalete quebrado', true);
SELECT pg_temp.expect_count($q$SELECT count(*) FROM instruments WHERE id = 'e1000000-7e57-4000-8000-000000000001' AND condition = 'needs_repair' AND status = 'maintenance'$q$, 1,
  'devolução atualiza estado e manda para manutenção');
SELECT pg_temp.expect_fail($q$SELECT create_instrument_loan('e1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000d', NULL, NULL)$q$,
  'instrumento em manutenção não é emprestado');

-- Fotos ----------------------------------------------------------------------
INSERT INTO instrument_photos (id, organization_id, instrument_id, stage, storage_path, mime_type, byte_size)
VALUES ('f1000000-7e57-4000-8000-000000000001', 'b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000001',
  'catalog', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000001/f1000000-7e57-4000-8000-000000000001.jpg',
  'image/jpeg', 1000);
SELECT pg_temp.expect_count($q$SELECT count(*) FROM instrument_photos WHERE stage = 'catalog'$q$, 1, 'admin adiciona foto do acervo');
SELECT pg_temp.expect_fail($q$INSERT INTO instrument_photos (id, organization_id, instrument_id, stage, storage_path, mime_type, byte_size)
  VALUES ('f1000000-7e57-4000-8000-000000000009', 'b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000001',
  'catalog', 'b1000000-7e57-4000-8000-000000000001/branding/x.jpg', 'image/jpeg', 1000)$q$, 'caminho fora da pasta do instrumento');
SELECT pg_temp.expect_fail(format($q$INSERT INTO instrument_photos (id, organization_id, instrument_id, loan_id, stage, storage_path, mime_type, byte_size)
  VALUES ('f1000000-7e57-4000-8000-000000000002', 'b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000002', %L,
  'checkout', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000002/f1000000-7e57-4000-8000-000000000002.jpg',
  'image/jpeg', 1000)$q$, :'loan2'), 'foto da entrega depois do aceite');
INSERT INTO instrument_photos (id, organization_id, instrument_id, loan_id, stage, storage_path, mime_type, byte_size)
VALUES ('f1000000-7e57-4000-8000-000000000003', 'b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000001', :'loan_id',
  'return', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000001/f1000000-7e57-4000-8000-000000000003.jpg',
  'image/jpeg', 1000);

-- Capa: só foto do acervo, uma por instrumento.
INSERT INTO instrument_photos (id, organization_id, instrument_id, stage, storage_path, mime_type, byte_size)
VALUES ('f1000000-7e57-4000-8000-000000000007', 'b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000001',
  'catalog', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000001/f1000000-7e57-4000-8000-000000000007.jpg',
  'image/jpeg', 1000);
SELECT set_instrument_primary_photo('f1000000-7e57-4000-8000-000000000001');
SELECT set_instrument_primary_photo('f1000000-7e57-4000-8000-000000000007');
SELECT pg_temp.expect_count($q$SELECT count(*) FROM instrument_photos WHERE is_primary AND id = 'f1000000-7e57-4000-8000-000000000007'
  AND NOT EXISTS (SELECT 1 FROM instrument_photos WHERE is_primary AND id <> 'f1000000-7e57-4000-8000-000000000007')$q$, 1,
  'trocar a capa deixa só uma');
SELECT pg_temp.expect_fail($q$SELECT set_instrument_primary_photo('f1000000-7e57-4000-8000-000000000003')$q$,
  'foto da devolução não vira capa');
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000c');
SELECT pg_temp.expect_fail($q$SELECT set_instrument_primary_photo('f1000000-7e57-4000-8000-000000000001')$q$,
  'membro não escolhe capa');
SELECT pg_temp.expect_count($q$WITH u AS (UPDATE instrument_photos SET is_primary = true WHERE id = 'f1000000-7e57-4000-8000-000000000001' RETURNING 1) SELECT count(*) FROM u$q$, 0,
  'sem UPDATE direto nas fotos (não há política de UPDATE)');
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');

INSERT INTO instruments (id, organization_id, name) VALUES
  ('e1000000-7e57-4000-8000-000000000003', 'b1000000-7e57-4000-8000-000000000001', 'Flauta');
SELECT create_instrument_loan('e1000000-7e57-4000-8000-000000000003', 'd1000000-7e57-4000-8000-00000000000d', NULL, NULL) AS loan3 \gset
INSERT INTO instrument_photos (id, organization_id, instrument_id, loan_id, stage, storage_path, mime_type, byte_size)
VALUES ('f1000000-7e57-4000-8000-000000000004', 'b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000003', :'loan3',
  'checkout', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000003/f1000000-7e57-4000-8000-000000000004.jpg',
  'image/jpeg', 1000);
SELECT pg_temp.expect_count($q$WITH d AS (DELETE FROM instrument_photos WHERE id = 'f1000000-7e57-4000-8000-000000000004' RETURNING 1) SELECT count(*) FROM d$q$, 1,
  'foto da entrega sai enquanto aguarda aceite');
INSERT INTO instrument_photos (id, organization_id, instrument_id, loan_id, stage, storage_path, mime_type, byte_size)
VALUES ('f1000000-7e57-4000-8000-000000000005', 'b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000003', :'loan3',
  'checkout', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000003/f1000000-7e57-4000-8000-000000000005.jpg',
  'image/jpeg', 1000);

INSERT INTO storage.objects (bucket_id, name)
VALUES ('org-assets', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000001/f1000000-7e57-4000-8000-000000000001.jpg');
SELECT pg_temp.expect_fail($q$INSERT INTO storage.objects (bucket_id, name)
  VALUES ('org-assets', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000001/sem-linha.jpg')$q$,
  'arquivo sem linha de foto não sobe');

SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000d');
SELECT accept_instrument_loan(:'loan3');
SELECT pg_temp.expect_count('SELECT count(*) FROM instrument_photos', 1, 'músico vê só a foto da entrega do próprio empréstimo');
SELECT pg_temp.expect_count($q$SELECT count(*) FROM storage.objects WHERE name LIKE '%/instruments/%'$q$, 0,
  'músico não lê arquivo de foto de instrumento alheio');

SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');
SELECT pg_temp.expect_fail($q$DELETE FROM instrument_photos WHERE id = 'f1000000-7e57-4000-8000-000000000005'$q$,
  'foto da entrega travada depois do aceite');
INSERT INTO storage.objects (bucket_id, name)
VALUES ('org-assets', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000003/f1000000-7e57-4000-8000-000000000005.jpg');
SELECT pg_temp.expect_count($q$SELECT count(*) FROM storage.objects WHERE name LIKE '%/f1000000-7e57-4000-8000-000000000005.jpg' AND instrument_storage_object_locked(name)$q$, 1,
  'arquivo da foto da entrega travado depois do aceite');
DELETE FROM instrument_photos WHERE id = 'f1000000-7e57-4000-8000-000000000001';
-- O DELETE da Storage API passa pela política de SELECT: o admin precisa ver o arquivo órfão.
SELECT pg_temp.expect_count($q$SELECT count(*) FROM storage.objects WHERE name LIKE '%/f1000000-7e57-4000-8000-000000000001.jpg' AND NOT instrument_storage_object_locked(name)$q$, 1,
  'admin ainda vê (e pode apagar) o arquivo depois de apagar a linha da foto');

RESET ROLE;
UPDATE plans SET max_storage_bytes = 1 WHERE id = (SELECT plan_id FROM organizations WHERE id = 'b1000000-7e57-4000-8000-000000000001');
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');
SELECT pg_temp.expect_fail($q$INSERT INTO instrument_photos (id, organization_id, instrument_id, stage, storage_path, mime_type, byte_size)
  VALUES ('f1000000-7e57-4000-8000-000000000006', 'b1000000-7e57-4000-8000-000000000001', 'e1000000-7e57-4000-8000-000000000001',
  'catalog', 'b1000000-7e57-4000-8000-000000000001/instruments/e1000000-7e57-4000-8000-000000000001/f1000000-7e57-4000-8000-000000000006.jpg',
  'image/jpeg', 2000)$q$, 'foto acima da cota do plano');

DELETE FROM musicians WHERE id = 'd1000000-7e57-4000-8000-00000000000c';
SELECT pg_temp.expect_count($q$SELECT count(*) FROM instrument_loans WHERE musician_id IS NULL AND musician_name_snapshot = 'Ana Músico'$q$, 1,
  'músico sem empréstimo aberto é excluído; histórico mantém o nome');

-- Exclusão da organização apaga tudo em cascata --------------------------------
RESET ROLE;
DELETE FROM organizations WHERE id = 'b1000000-7e57-4000-8000-000000000001';
SELECT pg_temp.expect_count($q$SELECT count(*) FROM instruments WHERE organization_id = 'b1000000-7e57-4000-8000-000000000001'$q$, 0,
  'exclusão da organização em cascata');

\echo 'TODOS OS TESTES PASSARAM'
ROLLBACK;
