-- Notificações para alunos (Fase 2).
--
-- Seis avisos novos, todos para quem participa (o músico com login vinculado):
--   * practice_assigned   nova tarefa de prática (por grupo ou individual)
--   * practice_due_soon   prazo chegando: às 12h (fuso da organização) avisa das tarefas
--                         que vencem entre 12h de hoje e 12h de amanhã e ainda não foram entregues
--   * practice_reviewed   retorno do professor (avaliada, refazer ou comentário novo)
--   * lesson_released     lição liberada numa peça (liberação gradual)
--   * event_scheduled     novo evento em que participa (ou foi incluído)
--   * event_cancelled     evento em que participa foi cancelado
--
-- Regras herdadas da Fase 1: criação só por gatilho, quem fez a ação não é avisado,
-- avisos não lidos com a mesma group_key se fundem, e um erro no aviso nunca impede a ação.
--
-- Recibos (notification_receipts): editar uma tarefa ou um evento apaga e recria o público,
-- e uma série recorrente gera dezenas de ocorrências. O recibo garante um aviso por
-- pessoa e assunto, mesmo depois que o aviso anterior foi lido.

-- ---------------------------------------------------------------------------
-- Tabela: novos assuntos e recibos
-- ---------------------------------------------------------------------------

ALTER TABLE notifications DROP CONSTRAINT notifications_subject_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_subject_type_check
  CHECK (subject_type IN ('practice_task', 'musician', 'group', 'event', 'piece'));

CREATE TABLE notification_receipts (
  recipient_id UUID NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  dedupe_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (recipient_id, dedupe_key)
);

CREATE INDEX notification_receipts_created_idx ON notification_receipts (created_at);

-- Só o banco usa: sem política, sem acesso do cliente.
ALTER TABLE notification_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON notification_receipts FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- Destinatários
-- ---------------------------------------------------------------------------

-- Logins dos músicos informados.
CREATE OR REPLACE FUNCTION musician_profile_ids(p_musician_ids UUID[])
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT m.user_id), '{}')
  FROM musicians m
  WHERE m.id = ANY (p_musician_ids) AND m.user_id IS NOT NULL;
$$;

-- Logins dos músicos dos grupos; p_roles NULL = qualquer papel.
CREATE OR REPLACE FUNCTION group_musician_profile_ids(p_group_ids UUID[], p_roles ensemble_role[])
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT m.user_id), '{}')
  FROM assignments a
  JOIN musicians m ON m.id = a.musician_id
  WHERE a.group_id = ANY (p_group_ids)
    AND m.user_id IS NOT NULL
    AND (p_roles IS NULL OR a.ensemble_role = ANY (p_roles));
$$;

-- Alunos de uma tarefa (individuais + membros dos grupos; professor e regente ficam de fora).
-- p_only_pending: só quem ainda não entregou (ou teve o envio devolvido para refazer).
CREATE OR REPLACE FUNCTION practice_task_student_profile_ids(p_task_id UUID, p_only_pending BOOLEAN)
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT m.user_id), '{}')
  FROM musicians m
  WHERE m.user_id IS NOT NULL
    AND (
      m.id IN (SELECT ptm.musician_id FROM practice_task_musicians ptm WHERE ptm.task_id = p_task_id)
      OR m.id IN (
        SELECT a.musician_id
        FROM practice_task_groups ptg
        JOIN assignments a ON a.group_id = ptg.group_id
        WHERE ptg.task_id = p_task_id
          AND a.ensemble_role IN ('member', 'section_lead')
      )
    )
    AND (
      NOT p_only_pending
      OR NOT EXISTS (
        SELECT 1 FROM practice_submissions s
        WHERE s.task_id = p_task_id
          AND s.musician_id = m.id
          AND s.status <> 'redo_requested'
      )
    );
$$;

-- Participantes de um evento: músicos dos grupos (qualquer papel) + músicos avulsos.
CREATE OR REPLACE FUNCTION event_audience_profile_ids(p_event_id UUID)
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT u), '{}')
  FROM (
    SELECT unnest(group_musician_profile_ids(
      ARRAY(SELECT eg.group_id FROM event_groups eg WHERE eg.event_id = p_event_id),
      NULL
    )) AS u
    UNION
    SELECT unnest(musician_profile_ids(
      ARRAY(SELECT em.musician_id FROM event_musicians em WHERE em.event_id = p_event_id)
    ))
  ) s;
$$;

-- ---------------------------------------------------------------------------
-- Aviso único por pessoa e assunto
-- ---------------------------------------------------------------------------

-- Como notify_recipients, mas pula quem já tem recibo de p_dedupe_key.
CREATE OR REPLACE FUNCTION notify_recipients_once(
  p_org_id UUID,
  p_recipients UUID[],
  p_dedupe_key TEXT,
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
  v_new UUID[];
BEGIN
  WITH inserted AS (
    INSERT INTO notification_receipts (recipient_id, dedupe_key)
    SELECT DISTINCT r.id, p_dedupe_key
    FROM unnest(p_recipients) AS r (id)
    WHERE r.id IS NOT NULL
      AND r.id IS DISTINCT FROM auth.uid()
      AND EXISTS (
        SELECT 1 FROM memberships mb
        WHERE mb.organization_id = p_org_id AND mb.user_id = r.id
      )
    ON CONFLICT (recipient_id, dedupe_key) DO NOTHING
    RETURNING recipient_id
  )
  SELECT COALESCE(array_agg(recipient_id), '{}') INTO v_new FROM inserted;

  IF cardinality(v_new) > 0 THEN
    PERFORM notify_recipients(
      p_org_id, v_new, p_kind, p_subject_type, p_subject_id,
      p_actor_musician_id, p_group_key, p_payload
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION musician_profile_ids(UUID[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION group_musician_profile_ids(UUID[], ensemble_role[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION practice_task_student_profile_ids(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION event_audience_profile_ids(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION notify_recipients_once(UUID, UUID[], TEXT, notification_kind, TEXT, UUID, UUID, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Gatilho: nova tarefa
-- ---------------------------------------------------------------------------

-- A tarefa é criada antes do público: o aviso nasce quando o grupo ou o aluno entra
-- na tarefa. Quem é incluído depois também é avisado; quem já foi, não de novo.
CREATE OR REPLACE FUNCTION notify_practice_assigned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task practice_tasks%ROWTYPE;
  v_recipients UUID[];
BEGIN
  BEGIN
    SELECT * INTO v_task FROM practice_tasks WHERE id = NEW.task_id;
    IF NOT FOUND OR v_task.closed_at IS NOT NULL THEN
      RETURN NEW;
    END IF;
    -- Prazo já passou: não há o que fazer com o aviso.
    IF v_task.due_at IS NOT NULL AND v_task.due_at < now() THEN
      RETURN NEW;
    END IF;

    IF TG_TABLE_NAME = 'practice_task_groups' THEN
      v_recipients := group_musician_profile_ids(
        ARRAY[NEW.group_id], ARRAY['member', 'section_lead']::ensemble_role[]
      );
    ELSE
      v_recipients := musician_profile_ids(ARRAY[NEW.musician_id]);
    END IF;

    PERFORM notify_recipients_once(
      v_task.organization_id,
      v_recipients,
      'practice_assigned:' || v_task.id,
      'practice_assigned',
      'practice_task',
      v_task.id,
      NULL,
      'practice_assigned:' || v_task.id,
      jsonb_build_object(
        'task_title', v_task.title,
        'due_at', v_task.due_at,
        'cadence', v_task.cadence
      )
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_practice_assigned falhou: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER practice_task_groups_notify_assigned
  AFTER INSERT ON practice_task_groups
  FOR EACH ROW EXECUTE FUNCTION notify_practice_assigned();

CREATE TRIGGER practice_task_musicians_notify_assigned
  AFTER INSERT ON practice_task_musicians
  FOR EACH ROW EXECUTE FUNCTION notify_practice_assigned();

-- ---------------------------------------------------------------------------
-- Agendado: prazo se aproximando
-- ---------------------------------------------------------------------------

-- Roda de hora em hora. Em cada organização, a partir das 12h locais, avisa das tarefas
-- de entrega única que vencem entre 12h de hoje e 12h de amanhã, para quem ainda não
-- entregou. O recibo inclui a data do prazo: prazo adiado para outro dia avisa de novo.
-- Tarefas criadas depois das 12h com prazo na janela entram na próxima rodada.
CREATE OR REPLACE FUNCTION notify_practice_due_soon()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task RECORD;
BEGIN
  FOR v_task IN
    SELECT t.*
    FROM organizations o
    CROSS JOIN LATERAL (
      SELECT
        COALESCE(o.time_zone, 'America/Sao_Paulo') AS tz,
        (now() AT TIME ZONE COALESCE(o.time_zone, 'America/Sao_Paulo')) AS local_now
    ) z
    JOIN practice_tasks t ON t.organization_id = o.id
    WHERE extract(HOUR FROM z.local_now) >= 12
      AND t.cadence = 'once'
      AND t.closed_at IS NULL
      AND t.due_at > now()
      AND t.due_at >= ((z.local_now::DATE + TIME '12:00') AT TIME ZONE z.tz)
      AND t.due_at < (((z.local_now::DATE + 1) + TIME '12:00') AT TIME ZONE z.tz)
  LOOP
    BEGIN
      PERFORM notify_recipients_once(
        v_task.organization_id,
        practice_task_student_profile_ids(v_task.id, TRUE),
        'practice_due_soon:' || v_task.id || ':' || v_task.due_at,
        'practice_due_soon',
        'practice_task',
        v_task.id,
        NULL,
        'practice_due_soon:' || v_task.id,
        jsonb_build_object('task_title', v_task.title, 'due_at', v_task.due_at)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'notify_practice_due_soon falhou na tarefa %: %', v_task.id, SQLERRM;
    END;
  END LOOP;

  -- Recibos antigos não evitam mais nada.
  DELETE FROM notification_receipts WHERE created_at < now() - INTERVAL '400 days';
END;
$$;

REVOKE ALL ON FUNCTION notify_practice_due_soon() FROM PUBLIC, anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
  'notify-practice-due-soon',
  '0 * * * *',
  'SELECT public.notify_practice_due_soon()'
);

-- ---------------------------------------------------------------------------
-- Gatilho: retorno do professor
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION notify_practice_reviewed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task practice_tasks%ROWTYPE;
  v_status_changed BOOLEAN;
  v_feedback_changed BOOLEAN;
BEGIN
  BEGIN
    IF NEW.status = 'submitted' THEN
      RETURN NEW;
    END IF;
    v_status_changed := NEW.status IS DISTINCT FROM OLD.status;
    v_feedback_changed := NULLIF(btrim(COALESCE(NEW.feedback, '')), '') IS NOT NULL
      AND NEW.feedback IS DISTINCT FROM OLD.feedback;
    IF NOT v_status_changed AND NOT v_feedback_changed THEN
      RETURN NEW;
    END IF;

    SELECT * INTO v_task FROM practice_tasks WHERE id = NEW.task_id;
    IF NOT FOUND THEN
      RETURN NEW;
    END IF;

    PERFORM notify_recipients(
      NEW.organization_id,
      musician_profile_ids(ARRAY[NEW.musician_id]),
      'practice_reviewed',
      'practice_task',
      v_task.id,
      NULL,
      'practice_reviewed:' || NEW.id,
      jsonb_build_object(
        'task_title', v_task.title,
        'review_status', NEW.status,
        'has_feedback', NULLIF(btrim(COALESCE(NEW.feedback, '')), '') IS NOT NULL
      )
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_practice_reviewed falhou: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER practice_submissions_notify_reviewed
  AFTER UPDATE OF status, feedback ON practice_submissions
  FOR EACH ROW EXECUTE FUNCTION notify_practice_reviewed();

-- ---------------------------------------------------------------------------
-- Gatilho: lição liberada
-- ---------------------------------------------------------------------------

-- Liberações da mesma peça no mesmo dia se fundem ("3 novas lições em ...").
-- Recibo por lição: revogar e liberar de novo não avisa outra vez.
CREATE OR REPLACE FUNCTION notify_lesson_released()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_piece pieces%ROWTYPE;
  v_label TEXT;
  v_recipients UUID[];
BEGIN
  BEGIN
    SELECT * INTO v_piece FROM pieces WHERE id = NEW.piece_id;
    IF NOT FOUND OR v_piece.deleted_at IS NOT NULL THEN
      RETURN NEW;
    END IF;

    IF NEW.toc_entry_id IS NOT NULL THEN
      SELECT label INTO v_label FROM piece_file_toc_entries WHERE id = NEW.toc_entry_id;
    ELSE
      SELECT COALESCE(NULLIF(btrim(title), ''), original_name) INTO v_label
      FROM piece_files WHERE id = NEW.piece_file_id;
    END IF;

    IF NEW.musician_id IS NOT NULL THEN
      v_recipients := musician_profile_ids(ARRAY[NEW.musician_id]);
    ELSE
      v_recipients := group_musician_profile_ids(
        ARRAY[NEW.group_id], ARRAY['member', 'section_lead']::ensemble_role[]
      );
    END IF;

    PERFORM notify_recipients_once(
      NEW.organization_id,
      v_recipients,
      'lesson_released:' || NEW.piece_file_id || ':' || COALESCE(NEW.toc_entry_id::TEXT, 'file'),
      'lesson_released',
      'piece',
      NEW.piece_id,
      NULL,
      'lesson_released:' || NEW.piece_id || ':' || current_date,
      jsonb_build_object('piece_title', v_piece.title, 'lesson_label', v_label)
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_lesson_released falhou: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER piece_lesson_releases_notify
  AFTER INSERT ON piece_lesson_releases
  FOR EACH ROW EXECUTE FUNCTION notify_lesson_released();

-- ---------------------------------------------------------------------------
-- Gatilho: novo evento
-- ---------------------------------------------------------------------------

-- O evento é criado antes do público; editar apaga e recria o público. O aviso nasce
-- quando o grupo ou o músico entra no evento, com recibo por evento (ou por série,
-- para a recorrência não virar dezenas de avisos).
CREATE OR REPLACE FUNCTION notify_event_scheduled()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_recipients UUID[];
  v_key TEXT;
BEGIN
  BEGIN
    SELECT * INTO v_event FROM events WHERE id = NEW.event_id;
    IF NOT FOUND OR v_event.cancelled_at IS NOT NULL OR v_event.starts_at < now() THEN
      RETURN NEW;
    END IF;

    IF TG_TABLE_NAME = 'event_groups' THEN
      v_recipients := group_musician_profile_ids(ARRAY[NEW.group_id], NULL);
    ELSE
      v_recipients := musician_profile_ids(ARRAY[NEW.musician_id]);
    END IF;

    v_key := CASE
      WHEN v_event.recurrence_id IS NOT NULL THEN 'event_scheduled:rec:' || v_event.recurrence_id
      ELSE 'event_scheduled:' || v_event.id
    END;

    PERFORM notify_recipients_once(
      v_event.organization_id,
      v_recipients,
      v_key,
      'event_scheduled',
      'event',
      v_event.id,
      NULL,
      v_key,
      jsonb_build_object(
        'event_title', v_event.title,
        'starts_at', v_event.starts_at,
        'recurring', v_event.recurrence_id IS NOT NULL
      )
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_event_scheduled falhou: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER event_groups_notify_scheduled
  AFTER INSERT ON event_groups
  FOR EACH ROW EXECUTE FUNCTION notify_event_scheduled();

CREATE TRIGGER event_musicians_notify_scheduled
  AFTER INSERT ON event_musicians
  FOR EACH ROW EXECUTE FUNCTION notify_event_scheduled();

-- ---------------------------------------------------------------------------
-- Gatilho: evento cancelado
-- ---------------------------------------------------------------------------

-- Só o cancelamento (cancelled_at), não a exclusão. Cancelar várias ocorrências de uma
-- série se funde num aviso. Desfazer o cancelamento remove o aviso ainda não lido.
CREATE OR REPLACE FUNCTION notify_event_cancelled()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    IF OLD.cancelled_at IS NOT NULL AND NEW.cancelled_at IS NULL THEN
      DELETE FROM notifications
      WHERE kind = 'event_cancelled'
        AND subject_id = NEW.id
        AND event_count = 1
        AND read_at IS NULL;
      RETURN NEW;
    END IF;

    IF OLD.cancelled_at IS NOT NULL OR NEW.cancelled_at IS NULL OR NEW.starts_at < now() THEN
      RETURN NEW;
    END IF;

    PERFORM notify_recipients(
      NEW.organization_id,
      event_audience_profile_ids(NEW.id),
      'event_cancelled',
      'event',
      NEW.id,
      NULL,
      CASE
        WHEN NEW.recurrence_id IS NOT NULL THEN 'event_cancelled:rec:' || NEW.recurrence_id
        ELSE 'event_cancelled:' || NEW.id
      END,
      jsonb_build_object('event_title', NEW.title, 'starts_at', NEW.starts_at)
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notify_event_cancelled falhou: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER events_notify_cancelled
  AFTER UPDATE OF cancelled_at ON events
  FOR EACH ROW EXECUTE FUNCTION notify_event_cancelled();

-- ---------------------------------------------------------------------------
-- Limpeza: avisos de eventos e peças excluídos
-- ---------------------------------------------------------------------------

CREATE TRIGGER events_delete_notifications
  AFTER DELETE ON events
  FOR EACH ROW EXECUTE FUNCTION delete_subject_notifications();

CREATE TRIGGER pieces_delete_notifications
  AFTER DELETE ON pieces
  FOR EACH ROW EXECUTE FUNCTION delete_subject_notifications();

-- ---------------------------------------------------------------------------
-- Sino para todos os membros
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION can_receive_notifications(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM memberships
    WHERE organization_id = p_org_id AND user_id = auth.uid()
  );
$$;
