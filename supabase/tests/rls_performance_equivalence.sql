-- Confere que a migration 20261201120000_rls_performance não muda o que cada
-- usuário enxerga: tira um retrato das linhas visíveis por usuário e por tabela,
-- aplica a migration, tira outro e compara. Também testa escrita de admin x membro.
-- Roda numa transação e desfaz no final: não altera o banco.
--
-- Rodar num banco local SEM a migration aplicada:
--   docker cp supabase/migrations/20261201120000_rls_performance.sql supabase_db_planner-kairos:/tmp/rls_performance.sql
--   docker cp supabase/tests/rls_performance_equivalence.sql supabase_db_planner-kairos:/tmp/rls_performance_equivalence.sql
--   docker exec supabase_db_planner-kairos psql -U postgres -q -f /tmp/rls_performance_equivalence.sql
-- No Git Bash, exporte MSYS_NO_PATHCONV=1 antes.

\set ON_ERROR_STOP 1
BEGIN;

CREATE TEMP TABLE rls_snapshot (
  phase TEXT NOT NULL,
  user_id UUID NOT NULL,
  table_name TEXT NOT NULL,
  row_hash TEXT NOT NULL
);
GRANT ALL ON rls_snapshot TO authenticated;

CREATE FUNCTION pg_temp.snapshot(p_phase TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
  v_user UUID;
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'assignments', 'groups', 'sections', 'parts', 'event_types', 'piece_categories',
    'musicians', 'events', 'event_groups', 'event_musicians', 'program_items',
    'pieces', 'piece_groups', 'piece_files', 'piece_file_part_links',
    'piece_file_toc_entries', 'piece_file_annotations', 'reading_playlist_items'
  ];
BEGIN
  FOR v_user IN SELECT id FROM auth.users LOOP
    PERFORM set_config(
      'request.jwt.claims',
      json_build_object('sub', v_user, 'role', 'authenticated')::TEXT,
      true
    );
    EXECUTE 'SET LOCAL ROLE authenticated';
    FOREACH v_table IN ARRAY v_tables LOOP
      EXECUTE format(
        'INSERT INTO rls_snapshot SELECT %L, %L, %L, md5(t::text) FROM public.%I t',
        p_phase, v_user, v_table, v_table
      );
    END LOOP;
    EXECUTE 'RESET ROLE';
  END LOOP;
END $$;

SELECT pg_temp.snapshot('before');

\i /tmp/rls_performance.sql

SELECT pg_temp.snapshot('after');

DO $$
DECLARE
  v_diff INT;
  v_total INT;
BEGIN
  SELECT count(*) INTO v_diff FROM (
    (SELECT user_id, table_name, row_hash FROM rls_snapshot WHERE phase = 'before'
     EXCEPT ALL
     SELECT user_id, table_name, row_hash FROM rls_snapshot WHERE phase = 'after')
    UNION ALL
    (SELECT user_id, table_name, row_hash FROM rls_snapshot WHERE phase = 'after'
     EXCEPT ALL
     SELECT user_id, table_name, row_hash FROM rls_snapshot WHERE phase = 'before')
  ) d;
  SELECT count(*) INTO v_total FROM rls_snapshot WHERE phase = 'before';
  IF v_diff > 0 THEN
    RAISE EXCEPTION 'FALHOU: % linhas visíveis mudaram', v_diff;
  END IF;
  RAISE NOTICE 'ok  visibilidade igual antes e depois (% linhas comparadas)', v_total;
END $$;

-- Escrita: admin escreve em groups; membro comum não.
DO $$
DECLARE
  v_admin UUID;
  v_member UUID;
  v_org UUID;
  v_count INT;
BEGIN
  -- Dois usuários comuns (não platform admin) numa mesma org: um admin, um membro.
  SELECT o.id INTO v_org FROM organizations o LIMIT 1;
  SELECT u.id INTO v_admin
  FROM auth.users u
  WHERE NOT EXISTS (SELECT 1 FROM platform_admins pa WHERE pa.user_id = u.id)
  ORDER BY u.id LIMIT 1;
  SELECT u.id INTO v_member
  FROM auth.users u
  WHERE NOT EXISTS (SELECT 1 FROM platform_admins pa WHERE pa.user_id = u.id)
    AND u.id <> v_admin
  ORDER BY u.id LIMIT 1;

  IF v_org IS NULL OR v_admin IS NULL OR v_member IS NULL THEN
    RAISE NOTICE 'pulado  teste de escrita (faltam org ou usuários no banco)';
    RETURN;
  END IF;

  INSERT INTO memberships (organization_id, user_id, access_role)
  VALUES (v_org, v_admin, 'admin'), (v_org, v_member, 'member')
  ON CONFLICT (organization_id, user_id) DO UPDATE SET access_role = EXCLUDED.access_role;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO groups (organization_id, name, kind) VALUES (v_org, '__rls_test__', 'other');
  UPDATE groups SET notes = 'x' WHERE name = '__rls_test__';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN RAISE EXCEPTION 'FALHOU: admin não atualizou o grupo'; END IF;
  RESET ROLE;
  RAISE NOTICE 'ok  admin cria e edita grupo';

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_member, 'role', 'authenticated')::TEXT, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO groups (organization_id, name, kind) VALUES (v_org, '__rls_test_member__', 'other');
    RAISE EXCEPTION 'FALHOU: membro criou grupo';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  UPDATE groups SET notes = 'y' WHERE name = '__rls_test__';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FALHOU: membro editou grupo'; END IF;
  DELETE FROM groups WHERE name = '__rls_test__';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FALHOU: membro apagou grupo'; END IF;
  RESET ROLE;
  RAISE NOTICE 'ok  membro não cria, edita nem apaga grupo';
END $$;

ROLLBACK;
