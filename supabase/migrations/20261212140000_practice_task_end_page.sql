-- Tarefa de estudo: trecho por intervalo de páginas ("de ... até ..."), como na
-- programação dos eventos. target_page continua sendo o início; target_end_page
-- (opcional) é a última página, inclusive. Sem fim, vale "a partir da página".

ALTER TABLE practice_tasks
  ADD COLUMN target_end_page INT
    CHECK (target_end_page IS NULL OR target_end_page > 0);

ALTER TABLE practice_tasks
  ADD CONSTRAINT practice_tasks_end_page_after_start CHECK (
    target_end_page IS NULL
    OR (target_page IS NOT NULL AND target_end_page >= target_page)
  );

CREATE OR REPLACE FUNCTION practice_tasks_normalize_and_check()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org UUID;
  v_piece_id UUID;
  v_file_id UUID;
  v_toc RECORD;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.organization_id <> OLD.organization_id THEN
      RAISE EXCEPTION 'practice_task_org_immutable';
    END IF;
    IF NEW.created_by IS DISTINCT FROM OLD.created_by AND NEW.created_by IS NOT NULL THEN
      RAISE EXCEPTION 'practice_task_creator_immutable';
    END IF;
  END IF;

  -- Obra removida: sem referência. Arquivo removido: fica só a obra.
  IF NEW.piece_id IS NULL THEN
    NEW.piece_file_id := NULL;
  END IF;
  IF NEW.piece_file_id IS NULL THEN
    NEW.toc_entry_id := NULL;
    NEW.toc_label_snapshot := NULL;
    NEW.target_page := NULL;
    NEW.target_end_page := NULL;
    NEW.target_x := NULL;
    NEW.target_y := NULL;
  END IF;

  IF NEW.piece_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.piece_id IS DISTINCT FROM OLD.piece_id) THEN
    SELECT organization_id INTO v_org FROM pieces WHERE id = NEW.piece_id;
    IF v_org IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'practice_task_invalid_piece';
    END IF;
  END IF;

  IF NEW.piece_file_id IS NOT NULL
     AND (TG_OP = 'INSERT'
          OR NEW.piece_file_id IS DISTINCT FROM OLD.piece_file_id
          OR NEW.piece_id IS DISTINCT FROM OLD.piece_id) THEN
    SELECT organization_id, piece_id INTO v_org, v_piece_id
    FROM piece_files WHERE id = NEW.piece_file_id;
    IF v_org IS DISTINCT FROM NEW.organization_id OR v_piece_id IS DISTINCT FROM NEW.piece_id THEN
      RAISE EXCEPTION 'practice_task_invalid_piece_file';
    END IF;
  END IF;

  -- Item do sumário escolhido/alterado: copia rótulo e posição do próprio item.
  IF NEW.toc_entry_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.toc_entry_id IS DISTINCT FROM OLD.toc_entry_id) THEN
    SELECT organization_id, piece_file_id, label, target_page_number, target_x, target_y
    INTO v_toc
    FROM piece_file_toc_entries WHERE id = NEW.toc_entry_id;
    IF NOT FOUND
       OR v_toc.organization_id IS DISTINCT FROM NEW.organization_id
       OR v_toc.piece_file_id IS DISTINCT FROM NEW.piece_file_id THEN
      RAISE EXCEPTION 'practice_task_invalid_toc_entry';
    END IF;
    NEW.toc_label_snapshot := v_toc.label;
    NEW.target_end_page := NULL;
    NEW.target_page := v_toc.target_page_number;
    NEW.target_x := v_toc.target_x;
    NEW.target_y := v_toc.target_y;
  END IF;

  -- Fim do trecho só vale com página inicial e nunca antes dela.
  IF NEW.target_page IS NULL OR NEW.target_end_page < NEW.target_page THEN
    NEW.target_end_page := NULL;
  END IF;

  IF NEW.linked_event_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.linked_event_id IS DISTINCT FROM OLD.linked_event_id) THEN
    SELECT organization_id INTO v_org FROM events WHERE id = NEW.linked_event_id;
    IF v_org IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'practice_task_invalid_event';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
