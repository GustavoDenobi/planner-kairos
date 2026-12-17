-- Teste das notificações internas (Fase 1), num banco local com as migrations aplicadas.
-- Roda tudo numa transação e desfaz no final: não altera o banco.
--
--   docker cp supabase/tests/notifications_rls.sql supabase_db_planner-kairos:/tmp/notifications_rls.sql
--   docker exec supabase_db_planner-kairos psql -U postgres -q -f /tmp/notifications_rls.sql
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

-- Conta avisos de um destinatário sem passar pela RLS (roda como postgres).
CREATE FUNCTION pg_temp.inbox(p_user UUID, p_where TEXT DEFAULT 'true') RETURNS INT LANGUAGE plpgsql AS $$
DECLARE v INT;
BEGIN
  EXECUTE format('SELECT count(*) FROM notifications WHERE recipient_id = %L AND (%s)', p_user, p_where) INTO v;
  RETURN v;
END $$;

GRANT EXECUTE ON FUNCTION pg_temp.expect_fail(TEXT, TEXT), pg_temp.expect_count(TEXT, INT, TEXT),
  pg_temp.act_as(UUID) TO authenticated;

-- Fixtures ------------------------------------------------------------------
-- a = owner (não é staff de grupo), b = professor G1, e = regente G1, d = professor G2,
-- c e g = alunos G1, f = aluno novo que entra pelo convite.
INSERT INTO auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
VALUES
  ('a1000000-7e57-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n-admin@t.test', '{"full_name":"Admin"}', now(), now()),
  ('a1000000-7e57-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n-prof@t.test', '{"full_name":"Prof"}', now(), now()),
  ('a1000000-7e57-4000-8000-00000000000c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n-aluno@t.test', '{"full_name":"Ana Souza"}', now(), now()),
  ('a1000000-7e57-4000-8000-00000000000d', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n-prof2@t.test', '{"full_name":"Prof Dois"}', now(), now()),
  ('a1000000-7e57-4000-8000-00000000000e', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n-regente@t.test', '{"full_name":"Regente"}', now(), now()),
  ('a1000000-7e57-4000-8000-00000000000f', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n-novo@t.test', '{"full_name":"Novo Aluno"}', now(), now()),
  ('a1000000-7e57-4000-8000-000000000010', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n-aluna2@t.test', '{"full_name":"Bia Lima"}', now(), now());

INSERT INTO organizations (id, name, slug, plan_id)
VALUES ('b1000000-7e57-4000-8000-000000000001', 'Org Avisos', 'org-teste-avisos', (SELECT id FROM plans LIMIT 1));

INSERT INTO memberships (organization_id, user_id, access_role) VALUES
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000a', 'owner'),
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000b', 'member'),
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000c', 'member'),
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000d', 'member'),
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000e', 'member'),
  ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-000000000010', 'member');

SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');

INSERT INTO groups (id, organization_id, name, kind) VALUES
  ('c1000000-7e57-4000-8000-000000000001', 'b1000000-7e57-4000-8000-000000000001', 'Cordas infantil', 'class'),
  ('c1000000-7e57-4000-8000-000000000002', 'b1000000-7e57-4000-8000-000000000001', 'Coral', 'choir');

INSERT INTO musicians (id, organization_id, full_name, user_id) VALUES
  ('d1000000-7e57-4000-8000-00000000000b', 'b1000000-7e57-4000-8000-000000000001', 'Prof', 'a1000000-7e57-4000-8000-00000000000b'),
  ('d1000000-7e57-4000-8000-00000000000c', 'b1000000-7e57-4000-8000-000000000001', 'Ana Souza', 'a1000000-7e57-4000-8000-00000000000c'),
  ('d1000000-7e57-4000-8000-00000000000d', 'b1000000-7e57-4000-8000-000000000001', 'Prof Dois', 'a1000000-7e57-4000-8000-00000000000d'),
  ('d1000000-7e57-4000-8000-00000000000e', 'b1000000-7e57-4000-8000-000000000001', 'Regente', 'a1000000-7e57-4000-8000-00000000000e'),
  ('d1000000-7e57-4000-8000-000000000010', 'b1000000-7e57-4000-8000-000000000001', 'Bia Lima', 'a1000000-7e57-4000-8000-000000000010'),
  -- Aluno cadastrado pelo admin, sem conta (para o claim).
  ('d1000000-7e57-4000-8000-000000000011', 'b1000000-7e57-4000-8000-000000000001', 'Caio Reis', NULL);

INSERT INTO assignments (organization_id, musician_id, group_id, ensemble_role) VALUES
  ('b1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000b', 'c1000000-7e57-4000-8000-000000000001', 'teacher'),
  ('b1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000e', 'c1000000-7e57-4000-8000-000000000001', 'conductor'),
  ('b1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000d', 'c1000000-7e57-4000-8000-000000000002', 'teacher'),
  ('b1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000c', 'c1000000-7e57-4000-8000-000000000001', 'member'),
  ('b1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-000000000010', 'c1000000-7e57-4000-8000-000000000001', 'member'),
  ('b1000000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-000000000011', 'c1000000-7e57-4000-8000-000000000001', 'member');

SELECT pg_temp.expect_count($q$SELECT count(*) FROM notifications WHERE organization_id = 'b1000000-7e57-4000-8000-000000000001'$q$, 0,
  'admin montando a turma não gera aviso');

-- Professor cria a tarefa -------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000b');

INSERT INTO practice_tasks (id, organization_id, title, due_at)
VALUES ('f1100000-7e57-4000-8000-000000000001', 'b1000000-7e57-4000-8000-000000000001', 'Escalas, semana 3', now() + interval '3 days');
INSERT INTO practice_task_groups (organization_id, task_id, group_id)
VALUES ('b1000000-7e57-4000-8000-000000000001', 'f1100000-7e57-4000-8000-000000000001', 'c1000000-7e57-4000-8000-000000000001');

-- Aluna entrega -------------------------------------------------------------------
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000c');
INSERT INTO practice_submissions (organization_id, task_id, musician_id, attempt, storage_path, mime_type, duration_ms, byte_size, student_note)
VALUES ('b1000000-7e57-4000-8000-000000000001', 'f1100000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000c', 1,
  'b1000000-7e57-4000-8000-000000000001/practice/f1100000-7e57-4000-8000-000000000001/d1000000-7e57-4000-8000-00000000000c/s1.webm',
  'audio/webm', 30000, 1234, 'nota particular');
SELECT pg_temp.expect_count('SELECT count(*) FROM notifications', 0, 'aluna não recebe aviso da própria entrega');

RESET ROLE;
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000b', $$kind = 'practice_submitted'$$)$q$, 1, 'professor do grupo recebe');
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000e', $$kind = 'practice_submitted'$$)$q$, 1, 'regente do grupo recebe');
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000a')$q$, 0, 'owner que não é staff do grupo não recebe');
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000d')$q$, 0, 'professor de outro grupo não recebe');
SELECT pg_temp.expect_count($q$SELECT count(*) FROM notifications
  WHERE recipient_id = 'a1000000-7e57-4000-8000-00000000000b'
    AND payload ->> 'musician_first_name' = 'Ana' AND payload ->> 'task_title' = 'Escalas, semana 3'
    AND NOT payload ? 'student_note' AND (payload ->> 'late_count')::INT = 0$q$, 1,
  'payload com primeiro nome e título, sem a nota do aluno');

-- Segunda aluna: fusão --------------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-000000000010');
INSERT INTO practice_submissions (organization_id, task_id, musician_id, attempt, storage_path, mime_type, duration_ms, byte_size)
VALUES ('b1000000-7e57-4000-8000-000000000001', 'f1100000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-000000000010', 1,
  'b1000000-7e57-4000-8000-000000000001/practice/f1100000-7e57-4000-8000-000000000001/d1000000-7e57-4000-8000-000000000010/s1.webm',
  'audio/webm', 30000, 1234);
RESET ROLE;
SELECT pg_temp.expect_count($q$SELECT count(*) FROM notifications
  WHERE recipient_id = 'a1000000-7e57-4000-8000-00000000000b' AND kind = 'practice_submitted'
    AND event_count = 2 AND cardinality(actor_musician_ids) = 2
    AND actor_musician_ids[2] = 'd1000000-7e57-4000-8000-000000000010'
    AND payload ->> 'musician_first_name' = 'Bia'$q$, 1,
  'duas entregas da mesma tarefa viram um aviso (contador 2, autora mais recente por último)');

-- Leitura e RLS -------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000b');
SELECT pg_temp.expect_count('SELECT count(*) FROM notifications', 1, 'professor lê só os próprios avisos');
SELECT pg_temp.expect_count('SELECT unread FROM count_unread_notifications()', 1, 'contador de não lidas');
SELECT pg_temp.expect_count($q$SELECT can_receive_notifications('b1000000-7e57-4000-8000-000000000001')::INT$q$, 1, 'professor pode receber avisos');
SELECT pg_temp.expect_fail($q$INSERT INTO notifications (organization_id, recipient_id, kind, subject_type, subject_id, group_key)
  VALUES ('b1000000-7e57-4000-8000-000000000001', 'a1000000-7e57-4000-8000-00000000000b', 'practice_submitted', 'practice_task',
  'f1100000-7e57-4000-8000-000000000001', 'x')$q$, 'cliente não cria aviso');
SELECT pg_temp.expect_fail($q$UPDATE notifications SET payload = '{}'::jsonb$q$, 'cliente não altera aviso direto');
SELECT pg_temp.expect_fail($q$DELETE FROM notifications$q$, 'cliente não apaga aviso');
SELECT pg_temp.expect_fail($q$SELECT notify_recipients('b1000000-7e57-4000-8000-000000000001', ARRAY['a1000000-7e57-4000-8000-00000000000d']::UUID[],
  'practice_submitted', 'practice_task', 'f1100000-7e57-4000-8000-000000000001', NULL, 'x', '{}')$q$, 'cliente não chama notify_recipients');

SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000c');
SELECT pg_temp.expect_count($q$SELECT can_receive_notifications('b1000000-7e57-4000-8000-000000000001')::INT$q$, 0, 'aluno não recebe avisos');
SELECT pg_temp.expect_count($q$SELECT mark_all_notifications_read('b1000000-7e57-4000-8000-000000000001')$q$, 0, 'aluno não marca avisos de outros');

SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000b');
SELECT pg_temp.expect_count($q$SELECT mark_subject_notifications_read('f1100000-7e57-4000-8000-000000000001')$q$, 1, 'professor marca avisos da tarefa como lidos');
SELECT pg_temp.expect_count('SELECT count(*) FROM count_unread_notifications()', 0, 'sem não lidas');

-- Entrega depois de lido: aviso novo, atrasado -----------------------------------
RESET ROLE;
UPDATE practice_tasks SET due_at = now() - interval '1 hour' WHERE id = 'f1100000-7e57-4000-8000-000000000001';
UPDATE practice_submissions SET status = 'redo_requested' WHERE musician_id = 'd1000000-7e57-4000-8000-00000000000c';
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000c');
INSERT INTO practice_submissions (organization_id, task_id, musician_id, attempt, storage_path, mime_type, duration_ms, byte_size)
VALUES ('b1000000-7e57-4000-8000-000000000001', 'f1100000-7e57-4000-8000-000000000001', 'd1000000-7e57-4000-8000-00000000000c', 2,
  'b1000000-7e57-4000-8000-000000000001/practice/f1100000-7e57-4000-8000-000000000001/d1000000-7e57-4000-8000-00000000000c/s2.webm',
  'audio/webm', 30000, 1234);
RESET ROLE;
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000b', $$kind = 'practice_submitted'$$)$q$, 2,
  'depois de lido, nova entrega cria aviso novo');
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000b',
  $$read_at IS NULL AND (payload ->> 'late_count')::INT = 1$$)$q$, 1, 'entrega atrasada contada');

-- Aluno entra pelo convite ----------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');
CREATE TEMP TABLE tmp_invite ON COMMIT DROP AS
  SELECT token FROM create_group_invite('c1000000-7e57-4000-8000-000000000001', now() + interval '1 day');
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000f');
SELECT redeem_group_invite((SELECT token FROM tmp_invite), '11999990000', '2014-05-10');
RESET ROLE;
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000a', $$kind = 'musician_joined'$$)$q$, 1, 'owner recebe aluno novo');
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000b', $$kind = 'musician_joined'$$)$q$, 1, 'professor do grupo recebe aluno novo');
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000e', $$kind = 'musician_joined'$$)$q$, 1, 'regente do grupo recebe aluno novo');
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000d', $$kind = 'musician_joined'$$)$q$, 0, 'professor de outro grupo não recebe');
SELECT pg_temp.expect_count($q$SELECT count(*) FROM notifications
  WHERE kind = 'musician_joined' AND payload ->> 'group_name' = 'Cordas infantil'
    AND NOT payload ? 'birth_date' AND NOT payload ? 'phone'$q$, 3, 'aviso sem nascimento nem telefone');

-- Aluno ativa a conta (claim) ---------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000a');
CREATE TEMP TABLE tmp_claim ON COMMIT DROP AS
  SELECT ensure_musician_claim_token('d1000000-7e57-4000-8000-000000000011') AS token;
RESET ROLE;
INSERT INTO auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
VALUES ('a1000000-7e57-4000-8000-000000000011', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n-caio@t.test', '{"full_name":"Caio"}', now(), now());
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-000000000011');
SELECT claim_musician((SELECT token FROM tmp_claim), 'Caio Reis');
RESET ROLE;
SELECT pg_temp.expect_count($q$SELECT pg_temp.inbox('a1000000-7e57-4000-8000-00000000000b',
  $$kind = 'musician_joined' AND payload ->> 'via' = 'claim'$$)$q$, 1, 'professor recebe conta ativada');

-- Limpeza -----------------------------------------------------------------------------
DELETE FROM practice_tasks WHERE id = 'f1100000-7e57-4000-8000-000000000001';
SELECT pg_temp.expect_count($q$SELECT count(*) FROM notifications WHERE kind = 'practice_submitted'
  AND organization_id = 'b1000000-7e57-4000-8000-000000000001'$q$, 0, 'tarefa apagada leva os avisos');
DELETE FROM musicians WHERE id = 'd1000000-7e57-4000-8000-000000000011';
SELECT pg_temp.expect_count($q$SELECT count(*) FROM notifications WHERE payload ->> 'via' = 'claim'
  AND organization_id = 'b1000000-7e57-4000-8000-000000000001'$q$, 0, 'músico apagado leva os avisos');

-- Assinaturas de push (migration 20261204160000) ------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000b');
SELECT save_push_subscription('web', 'https://push.example/prof', 'p', 'a', 'teste');
SELECT pg_temp.expect_count('SELECT count(*) FROM push_subscriptions', 1, 'professor vê a própria assinatura');
SELECT pg_temp.expect_fail($q$SELECT save_push_subscription('web', 'http://push.example/x', 'p', 'a')$q$, 'endpoint web precisa ser https');
SELECT pg_temp.expect_fail($q$INSERT INTO push_subscriptions (profile_id, platform, endpoint, p256dh, auth)
  VALUES ('a1000000-7e57-4000-8000-00000000000b', 'web', 'https://push.example/y', 'p', 'a')$q$, 'cliente não grava assinatura direto');
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000e');
SELECT pg_temp.expect_count('SELECT count(*) FROM push_subscriptions', 0, 'regente não vê assinatura do professor');
SELECT delete_push_subscription('https://push.example/prof');
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000b');
SELECT pg_temp.expect_count('SELECT count(*) FROM push_subscriptions', 1, 'outro usuário não apaga a assinatura');
-- O mesmo navegador usado por outra pessoa passa a ser dela.
SELECT pg_temp.act_as('a1000000-7e57-4000-8000-00000000000e');
SELECT save_push_subscription('web', 'https://push.example/prof', 'p', 'a', 'teste');
RESET ROLE;
SELECT pg_temp.expect_count($q$SELECT count(*) FROM push_subscriptions
  WHERE endpoint = 'https://push.example/prof' AND profile_id = 'a1000000-7e57-4000-8000-00000000000e'$q$, 1,
  'navegador compartilhado passa para quem assinou por último');

\echo 'TODOS OS TESTES PASSARAM'
ROLLBACK;
