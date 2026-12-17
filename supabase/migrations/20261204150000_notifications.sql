-- Notificações internas (Fase 1): avisos para professores, regentes e admins.
--
-- * Uma linha por destinatário. Quem cria são gatilhos no banco (SECURITY DEFINER),
--   nunca o cliente: o aviso nasce na mesma transação do fato.
-- * Avisos não lidos com a mesma group_key se fundem (contador + atores distintos),
--   para um regente com 80 alunos não receber 80 avisos da mesma tarefa.
-- * O payload guarda só IDs e textos não sensíveis (primeiro nome, título da tarefa,
--   nome do grupo): nada de telefone, e-mail, nascimento ou nota do aluno.
-- * Alunos ainda não recebem avisos. Plano completo em plano-notificacoes-fase1.md.

-- ---------------------------------------------------------------------------
-- Tabela
-- ---------------------------------------------------------------------------

CREATE TYPE notification_kind AS ENUM (
  'practice_submitted',  -- aluno entregou gravação (payload.late_count conta as atrasadas)
  'musician_joined'      -- aluno entrou pelo convite de grupo ou ativou a conta (claim)
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  kind notification_kind NOT NULL,
  -- Entidade principal, usada para o link. Polimórfica: limpeza por gatilho (abaixo).
  subject_type TEXT NOT NULL CHECK (subject_type IN ('practice_task', 'musician', 'group')),
  subject_id UUID NOT NULL,
  -- Músicos que causaram o aviso (distintos), o mais recente por último.
  actor_musician_ids UUID[] NOT NULL DEFAULT '{}',
  group_key TEXT NOT NULL,
  event_count INT NOT NULL DEFAULT 1 CHECK (event_count > 0),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Muda a cada fusão; ordena a lista.
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX notifications_recipient_idx
  ON notifications (recipient_id, organization_id, updated_at DESC);
CREATE INDEX notifications_unread_idx
  ON notifications (recipient_id, organization_id) WHERE read_at IS NULL;
CREATE INDEX notifications_subject_idx ON notifications (subject_id);
-- No máximo um aviso NÃO LIDO por chave e destinatário: é onde a fusão acontece.
CREATE UNIQUE INDEX notifications_open_group_uidx
  ON notifications (recipient_id, group_key) WHERE read_at IS NULL;

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY notifications_select_own ON notifications
  FOR SELECT USING (recipient_id = (SELECT auth.uid()));

-- Sem INSERT/UPDATE/DELETE para o cliente: criação por gatilho, leitura marcada por RPC.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON notifications FROM anon, authenticated;
REVOKE ALL ON notifications FROM anon;

-- ---------------------------------------------------------------------------
-- Destinatários
-- ---------------------------------------------------------------------------

-- Perfis com papel de professor ou regente nos grupos dados.
CREATE OR REPLACE FUNCTION group_staff_profile_ids(p_org_id UUID, p_group_ids UUID[])
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT m.user_id), '{}')
  FROM assignments a
  JOIN musicians m ON m.id = a.musician_id
  WHERE a.organization_id = p_org_id
    AND a.group_id = ANY (p_group_ids)
    AND a.ensemble_role IN ('teacher', 'conductor')
    AND m.user_id IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION org_admin_profile_ids(p_org_id UUID)
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(user_id), '{}')
  FROM memberships
  WHERE organization_id = p_org_id
    AND access_role IN ('owner', 'admin');
$$;

-- Professor/regente em algum grupo da organização, ou admin/owner.
CREATE OR REPLACE FUNCTION is_org_staff_profile(p_org_id UUID, p_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships
    WHERE organization_id = p_org_id
      AND user_id = p_profile_id
      AND access_role IN ('owner', 'admin')
  ) OR EXISTS (
    SELECT 1
    FROM assignments a
    JOIN musicians m ON m.id = a.musician_id
    WHERE a.organization_id = p_org_id
      AND m.user_id = p_profile_id
      AND a.ensemble_role IN ('teacher', 'conductor')
  );
$$;

-- ---------------------------------------------------------------------------
-- Criação (com fusão)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION notify_recipients(
  p_org_id UUID,
  p_recipients UUID[],
  p_kind notification_kind,
  p_subject_type TEXT,
  p_subject_id UUID,
  p_actor_musician_id UUID,
  p_group_key TEXT,
  p_payload JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := auth.uid();
BEGIN
  INSERT INTO notifications AS n (
    organization_id, recipient_id, kind, subject_type, subject_id,
    actor_musician_ids, group_key, payload
  )
  SELECT
    p_org_id, r.id, p_kind, p_subject_type, p_subject_id,
    CASE WHEN p_actor_musician_id IS NULL THEN '{}'::UUID[] ELSE ARRAY[p_actor_musician_id] END,
    p_group_key, COALESCE(p_payload, '{}'::jsonb)
  FROM (SELECT DISTINCT unnest(p_recipients) AS id) r
  WHERE r.id IS NOT NULL
    -- Quem fez a ação não é avisado dela.
    AND r.id IS DISTINCT FROM v_actor
    -- Só quem ainda é membro da organização.
    AND EXISTS (
      SELECT 1 FROM memberships mb
      WHERE mb.organization_id = p_org_id AND mb.user_id = r.id
    )
  ON CONFLICT (recipient_id, group_key) WHERE read_at IS NULL DO UPDATE SET
    event_count = n.event_count + 1,
    actor_musician_ids = CASE
      WHEN cardinality(EXCLUDED.actor_musician_ids) = 0 THEN n.actor_musician_ids
      ELSE array_append(
        array_remove(n.actor_musician_ids, EXCLUDED.actor_musician_ids[1]),
        EXCLUDED.actor_musician_ids[1]
      )
    END,
    payload = n.payload || EXCLUDED.payload || CASE
      WHEN EXCLUDED.payload ? 'late_count' THEN jsonb_build_object(
        'late_count',
        COALESCE((n.payload ->> 'late_count')::INT, 0) + (EXCLUDED.payload ->> 'late_count')::INT
      )
      ELSE '{}'::jsonb
    END,
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION notify_recipients(UUID, UUID[], notification_kind, TEXT, UUID, UUID, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION musician_first_name(p_full_name TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT NULLIF(split_part(btrim(COALESCE(p_full_name, '')), ' ', 1), '');
$$;

-- ---------------------------------------------------------------------------
-- Gatilho: atividade entregue
-- ---------------------------------------------------------------------------

-- Destinatários espelham can_manage_practice_task, sem admin: quem criou a tarefa
-- (se ainda é staff) e professores/regentes dos grupos da tarefa.
CREATE OR REPLACE FUNCTION notify_practice_submitted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task practice_tasks%ROWTYPE;
  v_group_ids UUID[];
  v_recipients UUID[];
  v_first_name TEXT;
  v_late BOOLEAN;
BEGIN
  BEGIN
    SELECT * INTO v_task FROM practice_tasks WHERE id = NEW.task_id;
    IF NOT FOUND THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(group_id), '{}') INTO v_group_ids
    FROM practice_task_groups WHERE task_id = v_task.id;

    v_recipients := group_staff_profile_ids(v_task.organization_id, v_group_ids);
    IF v_task.created_by IS NOT NULL
      AND is_org_staff_profile(v_task.organization_id, v_task.created_by) THEN
      v_recipients := v_recipients || v_task.created_by;
    END IF;

    SELECT musician_first_name(full_name) INTO v_first_name
    FROM musicians WHERE id = NEW.musician_id;

    -- Tarefa diária não tem envio atrasado (dia sem entrega vira falta).
    v_late := v_task.cadence = 'once' AND NEW.submitted_at > v_task.due_at;

    PERFORM notify_recipients(
      v_task.organization_id,
      v_recipients,
      'practice_submitted',
      'practice_task',
      v_task.id,
      NEW.musician_id,
      'practice_submitted:' || v_task.id,
      jsonb_build_object(
        'task_title', v_task.title,
        'musician_first_name', v_first_name,
        'late_count', CASE WHEN v_late THEN 1 ELSE 0 END
      )
    );
  EXCEPTION WHEN OTHERS THEN
    -- Um erro no aviso nunca pode impedir a entrega do aluno.
    RAISE WARNING 'notify_practice_submitted falhou: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER practice_submissions_notify
  AFTER INSERT ON practice_submissions
  FOR EACH ROW EXECUTE FUNCTION notify_practice_submitted();

-- ---------------------------------------------------------------------------
-- Gatilho: aluno entrou pelo convite de grupo
-- ---------------------------------------------------------------------------

-- redeem_group_invite cria o músico e a atribuição como o próprio aluno (auth.uid()).
-- Admin montando a turma não gera aviso: só quando o próprio aluno entra.
CREATE OR REPLACE FUNCTION notify_musician_joined_group()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_musician musicians%ROWTYPE;
  v_group_name TEXT;
BEGIN
  BEGIN
    IF NEW.ensemble_role <> 'member' THEN
      RETURN NEW;
    END IF;

    SELECT * INTO v_musician FROM musicians WHERE id = NEW.musician_id;
    IF v_musician.user_id IS NULL OR v_musician.user_id IS DISTINCT FROM auth.uid() THEN
      RETURN NEW;
    END IF;

    SELECT name INTO v_group_name FROM groups WHERE id = NEW.group_id;

    PERFORM notify_recipients(
      NEW.organization_id,
      group_staff_profile_ids(NEW.organization_id, ARRAY[NEW.group_id])
        || org_admin_profile_ids(NEW.organization_id),
      'musician_joined',
      'group',
      NEW.group_id,
      NEW.musician_id,
      'musician_joined:' || NEW.group_id || ':' || current_date,
      jsonb_build_object(
        'group_name', v_group_name,
        'musician_first_name', musician_first_name(v_musician.full_name),
        'via', 'invite'
      )
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_musician_joined_group falhou: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER assignments_notify_joined
  AFTER INSERT ON assignments
  FOR EACH ROW EXECUTE FUNCTION notify_musician_joined_group();

-- ---------------------------------------------------------------------------
-- Gatilho: aluno ativou a conta (claim)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION notify_musician_claimed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_ids UUID[];
BEGIN
  BEGIN
    IF OLD.user_id IS NOT NULL OR NEW.user_id IS NULL
      OR NEW.user_id IS DISTINCT FROM auth.uid() THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(group_id), '{}') INTO v_group_ids
    FROM assignments WHERE musician_id = NEW.id;

    PERFORM notify_recipients(
      NEW.organization_id,
      group_staff_profile_ids(NEW.organization_id, v_group_ids)
        || org_admin_profile_ids(NEW.organization_id),
      'musician_joined',
      'musician',
      NEW.id,
      NEW.id,
      'musician_joined:claim:' || current_date,
      jsonb_build_object(
        'musician_first_name', musician_first_name(NEW.full_name),
        'via', 'claim'
      )
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_musician_claimed falhou: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER musicians_notify_claimed
  AFTER UPDATE OF user_id ON musicians
  FOR EACH ROW EXECUTE FUNCTION notify_musician_claimed();

-- ---------------------------------------------------------------------------
-- Limpeza de avisos órfãos (subject polimórfico)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION delete_subject_notifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM notifications WHERE subject_id = OLD.id;
  -- Músico excluído: some também dos avisos agrupados em que aparece como autor.
  IF TG_TABLE_NAME = 'musicians' THEN
    DELETE FROM notifications
    WHERE organization_id = OLD.organization_id
      AND actor_musician_ids = ARRAY[OLD.id];
    UPDATE notifications
    SET actor_musician_ids = array_remove(actor_musician_ids, OLD.id)
    WHERE organization_id = OLD.organization_id
      AND OLD.id = ANY (actor_musician_ids);
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER practice_tasks_delete_notifications
  AFTER DELETE ON practice_tasks
  FOR EACH ROW EXECUTE FUNCTION delete_subject_notifications();

CREATE TRIGGER musicians_delete_notifications
  AFTER DELETE ON musicians
  FOR EACH ROW EXECUTE FUNCTION delete_subject_notifications();

CREATE TRIGGER groups_delete_notifications
  AFTER DELETE ON groups
  FOR EACH ROW EXECUTE FUNCTION delete_subject_notifications();

-- ---------------------------------------------------------------------------
-- RPCs do cliente
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION mark_notifications_read(p_ids UUID[])
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE notifications
  SET read_at = now()
  WHERE id = ANY (p_ids)
    AND recipient_id = auth.uid()
    AND read_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION mark_subject_notifications_read(p_subject_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE notifications
  SET read_at = now()
  WHERE subject_id = p_subject_id
    AND recipient_id = auth.uid()
    AND read_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION mark_all_notifications_read(p_org_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE notifications
  SET read_at = now()
  WHERE organization_id = p_org_id
    AND recipient_id = auth.uid()
    AND read_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION count_unread_notifications()
RETURNS TABLE (organization_id UUID, unread INT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT n.organization_id, COUNT(*)::INT
  FROM notifications n
  WHERE n.recipient_id = auth.uid()
    AND n.read_at IS NULL
  GROUP BY n.organization_id;
$$;

-- Mostra o sino: professor/regente em algum grupo ou admin/owner.
CREATE OR REPLACE FUNCTION can_receive_notifications(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND is_org_staff_profile(p_org_id, auth.uid());
$$;

REVOKE ALL ON FUNCTION group_staff_profile_ids(UUID, UUID[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION org_admin_profile_ids(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION is_org_staff_profile(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mark_notifications_read(UUID[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION mark_subject_notifications_read(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION mark_all_notifications_read(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION count_unread_notifications() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION can_receive_notifications(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION mark_notifications_read(UUID[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION mark_subject_notifications_read(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION mark_all_notifications_read(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION count_unread_notifications() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION can_receive_notifications(UUID) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Realtime (respeita a RLS: cada um recebe só as próprias linhas)
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
  END IF;
END $$;
