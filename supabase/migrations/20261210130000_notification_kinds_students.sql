-- Notificações para alunos (Fase 2): novos tipos de aviso.
-- Fica numa migração separada porque um valor novo de enum só pode ser usado
-- depois que a transação que o criou confirma. Os gatilhos estão em
-- 20261210130100_student_notifications.sql.

ALTER TYPE notification_kind ADD VALUE IF NOT EXISTS 'practice_assigned';  -- nova tarefa de prática
ALTER TYPE notification_kind ADD VALUE IF NOT EXISTS 'practice_due_soon';  -- prazo da tarefa se aproximando
ALTER TYPE notification_kind ADD VALUE IF NOT EXISTS 'practice_reviewed';  -- retorno do professor sobre a entrega
ALTER TYPE notification_kind ADD VALUE IF NOT EXISTS 'lesson_released';    -- lição liberada numa peça
ALTER TYPE notification_kind ADD VALUE IF NOT EXISTS 'event_scheduled';    -- novo evento em que participa
ALTER TYPE notification_kind ADD VALUE IF NOT EXISTS 'event_cancelled';    -- evento em que participa foi cancelado
