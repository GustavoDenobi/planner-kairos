-- Trechos por compasso na programação do evento, no setlist e na tarefa.
--
-- Vale o número do compasso, contado dentro do item do sumário (ou do começo do arquivo, sem
-- item): assim o vínculo sobrevive a um reajuste das linhas. 0 é a anacruse; sem compasso
-- final, vai até o fim. As páginas são gravadas junto: a liberação de lições depende delas, e o
-- trecho ainda abre no lugar certo se os compassos forem apagados.

ALTER TABLE program_item_units
  ADD COLUMN start_measure INT CHECK (start_measure >= 0),
  ADD COLUMN end_measure INT CHECK (end_measure >= 0),
  ADD CONSTRAINT program_item_units_measures_check CHECK (
    (start_measure IS NULL AND end_measure IS NULL)
    OR (start_measure IS NOT NULL AND start_page IS NOT NULL AND (end_measure IS NULL OR end_measure >= start_measure))
  );

ALTER TABLE reading_playlist_items
  ADD COLUMN start_measure INT CHECK (start_measure >= 0),
  ADD COLUMN end_measure INT CHECK (end_measure >= 0),
  ADD CONSTRAINT reading_playlist_items_measures_check CHECK (
    (start_measure IS NULL AND end_measure IS NULL)
    OR (start_measure IS NOT NULL AND start_page IS NOT NULL AND (end_measure IS NULL OR end_measure >= start_measure))
  );

ALTER TABLE practice_tasks
  ADD COLUMN target_measure INT CHECK (target_measure >= 0),
  ADD COLUMN target_end_measure INT CHECK (target_end_measure >= 0),
  ADD CONSTRAINT practice_tasks_measures_check CHECK (
    (target_measure IS NULL AND target_end_measure IS NULL)
    OR (target_measure IS NOT NULL AND target_page IS NOT NULL AND (target_end_measure IS NULL OR target_end_measure >= target_measure))
  );

-- Item do sumário com compassos também guarda as páginas.
ALTER TABLE reading_playlist_items
  DROP CONSTRAINT reading_playlist_items_reference_check,
  ADD CONSTRAINT reading_playlist_items_reference_check CHECK (
    (
      reference_kind IS NULL
      AND start_page IS NULL
      AND end_page IS NULL
      AND piece_file_toc_entry_id IS NULL
      AND navigation_shortcut_id IS NULL
    )
    OR (
      reference_kind = 'page'
      AND piece_file_toc_entry_id IS NULL
      AND navigation_shortcut_id IS NULL
      AND (start_page IS NOT NULL OR end_page IS NOT NULL)
    )
    OR (
      reference_kind = 'toc'
      AND piece_file_toc_entry_id IS NOT NULL
      AND navigation_shortcut_id IS NULL
      AND (start_measure IS NOT NULL OR (start_page IS NULL AND end_page IS NULL))
    )
    OR (
      reference_kind = 'shortcut'
      AND navigation_shortcut_id IS NOT NULL
      AND piece_file_toc_entry_id IS NULL
      AND start_page IS NULL
      AND end_page IS NULL
    )
  );

CREATE OR REPLACE FUNCTION check_program_item_unit_org()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_program_org UUID;
  v_file_org UUID;
  v_shortcut_org UUID;
  v_shortcut_file UUID;
  v_toc_org UUID;
  v_toc_file UUID;
BEGIN
  -- Item do sumário apagado: o número do compasso perde o sentido; ficam as páginas.
  IF TG_OP = 'UPDATE'
     AND NEW.piece_file_toc_entry_id IS NULL
     AND OLD.piece_file_toc_entry_id IS NOT NULL
     AND NEW.start_measure IS NOT DISTINCT FROM OLD.start_measure THEN
    NEW.start_measure := NULL;
    NEW.end_measure := NULL;
  END IF;

  SELECT organization_id INTO v_program_org
  FROM program_items
  WHERE id = NEW.program_item_id;

  IF v_program_org IS NULL THEN
    RAISE EXCEPTION 'program_item_unit_invalid_program_item';
  END IF;

  IF v_program_org <> NEW.organization_id THEN
    RAISE EXCEPTION 'program_item_unit_program_org_mismatch';
  END IF;

  SELECT organization_id INTO v_file_org FROM piece_files WHERE id = NEW.piece_file_id;

  IF v_file_org IS NULL THEN
    RAISE EXCEPTION 'program_item_unit_invalid_piece_file';
  END IF;

  IF v_file_org <> NEW.organization_id THEN
    RAISE EXCEPTION 'program_item_unit_file_org_mismatch';
  END IF;

  IF NEW.navigation_shortcut_id IS NOT NULL THEN
    SELECT organization_id, piece_file_id
    INTO v_shortcut_org, v_shortcut_file
    FROM piece_file_navigation_shortcuts
    WHERE id = NEW.navigation_shortcut_id;

    IF v_shortcut_org IS NULL THEN
      RAISE EXCEPTION 'program_item_unit_invalid_navigation_shortcut';
    END IF;

    IF v_shortcut_org <> NEW.organization_id THEN
      RAISE EXCEPTION 'program_item_unit_shortcut_org_mismatch';
    END IF;

    IF v_shortcut_file <> NEW.piece_file_id THEN
      RAISE EXCEPTION 'program_item_unit_shortcut_file_mismatch';
    END IF;
  END IF;

  IF NEW.piece_file_toc_entry_id IS NOT NULL THEN
    SELECT organization_id, piece_file_id
    INTO v_toc_org, v_toc_file
    FROM piece_file_toc_entries
    WHERE id = NEW.piece_file_toc_entry_id;

    IF v_toc_org IS NULL THEN
      RAISE EXCEPTION 'program_item_unit_invalid_toc_entry';
    END IF;

    IF v_toc_org <> NEW.organization_id THEN
      RAISE EXCEPTION 'program_item_unit_toc_org_mismatch';
    END IF;

    IF v_toc_file <> NEW.piece_file_id THEN
      RAISE EXCEPTION 'program_item_unit_toc_file_mismatch';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION check_reading_playlist_item_reference()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_toc_org UUID;
  v_toc_file UUID;
  v_shortcut_org UUID;
  v_shortcut_file UUID;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.reference_kind = 'toc'
       AND NEW.piece_file_toc_entry_id IS NULL
       AND OLD.piece_file_toc_entry_id IS NOT NULL THEN
      -- Com compassos, as páginas foram gravadas junto e continuam valendo.
      IF NEW.start_page IS NOT NULL THEN
        NEW.reference_kind := 'page';
      ELSE
        NEW.reference_kind := NULL;
      END IF;
      NEW.start_measure := NULL;
      NEW.end_measure := NULL;
    END IF;

    IF NEW.reference_kind = 'shortcut'
       AND NEW.navigation_shortcut_id IS NULL
       AND OLD.navigation_shortcut_id IS NOT NULL THEN
      NEW.reference_kind := NULL;
    END IF;
  END IF;

  IF NEW.piece_file_toc_entry_id IS NOT NULL THEN
    SELECT organization_id, piece_file_id
    INTO v_toc_org, v_toc_file
    FROM piece_file_toc_entries
    WHERE id = NEW.piece_file_toc_entry_id;

    IF v_toc_org IS NULL THEN
      RAISE EXCEPTION 'reading_playlist_item_invalid_toc_entry';
    END IF;

    IF v_toc_org <> NEW.organization_id THEN
      RAISE EXCEPTION 'reading_playlist_item_toc_org_mismatch';
    END IF;

    IF v_toc_file <> NEW.piece_file_id THEN
      RAISE EXCEPTION 'reading_playlist_item_toc_file_mismatch';
    END IF;
  END IF;

  IF NEW.navigation_shortcut_id IS NOT NULL THEN
    SELECT organization_id, piece_file_id
    INTO v_shortcut_org, v_shortcut_file
    FROM piece_file_navigation_shortcuts
    WHERE id = NEW.navigation_shortcut_id;

    IF v_shortcut_org IS NULL THEN
      RAISE EXCEPTION 'reading_playlist_item_invalid_navigation_shortcut';
    END IF;

    IF v_shortcut_org <> NEW.organization_id THEN
      RAISE EXCEPTION 'reading_playlist_item_shortcut_org_mismatch';
    END IF;

    IF v_shortcut_file <> NEW.piece_file_id THEN
      RAISE EXCEPTION 'reading_playlist_item_shortcut_file_mismatch';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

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
    NEW.target_measure := NULL;
    NEW.target_end_measure := NULL;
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
    -- Com compassos, a página é a do primeiro deles, e não a do começo do item.
    IF NEW.target_measure IS NULL OR NEW.target_page IS NULL THEN
      NEW.target_page := v_toc.target_page_number;
      NEW.target_x := v_toc.target_x;
      NEW.target_y := v_toc.target_y;
    END IF;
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

CREATE OR REPLACE FUNCTION append_piece_to_event_programs(
  p_org_id UUID,
  p_piece_id UUID,
  p_event_ids UUID[],
  p_units JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_event_id UUID;
  v_event RECORD;
  v_item_id UUID;
  v_next_sort INT;
  v_results JSONB := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_event_ids IS NULL OR cardinality(p_event_ids) = 0 THEN
    RETURN v_results;
  END IF;

  IF cardinality(p_event_ids) > 100 THEN
    RAISE EXCEPTION 'too_many_events';
  END IF;

  IF p_units IS NULL THEN
    p_units := '[]'::jsonb;
  END IF;

  FOR v_event_id IN SELECT DISTINCT unnest(p_event_ids) LOOP
    SELECT e.id, e.cancelled_at
    INTO v_event
    FROM events e
    WHERE e.id = v_event_id
      AND e.organization_id = p_org_id;

    IF NOT FOUND THEN
      v_results := v_results || jsonb_build_object('event_id', v_event_id, 'status', 'not_found');
      CONTINUE;
    END IF;

    IF v_event.cancelled_at IS NOT NULL THEN
      v_results := v_results || jsonb_build_object('event_id', v_event_id, 'status', 'cancelled');
      CONTINUE;
    END IF;

    IF NOT can_write_event(v_event_id) THEN
      v_results := v_results || jsonb_build_object('event_id', v_event_id, 'status', 'forbidden');
      CONTINUE;
    END IF;

    -- Serializa inserções concorrentes no mesmo evento para não repetir sort_order.
    PERFORM 1 FROM events WHERE id = v_event_id FOR UPDATE;

    SELECT COALESCE(MAX(sort_order) + 1, 0)
    INTO v_next_sort
    FROM program_items
    WHERE event_id = v_event_id;

    INSERT INTO program_items (organization_id, event_id, piece_id, sort_order, status)
    VALUES (p_org_id, v_event_id, p_piece_id, v_next_sort, 'planned')
    RETURNING id INTO v_item_id;

    INSERT INTO program_item_units (
      organization_id,
      program_item_id,
      piece_file_id,
      sort_order,
      start_page,
      end_page,
      start_measure,
      end_measure,
      navigation_shortcut_id,
      piece_file_toc_entry_id,
      label
    )
    SELECT
      p_org_id,
      v_item_id,
      (unit.value ->> 'piece_file_id')::uuid,
      COALESCE((unit.value ->> 'sort_order')::int, (unit.ordinality - 1)::int),
      (unit.value ->> 'start_page')::int,
      (unit.value ->> 'end_page')::int,
      (unit.value ->> 'start_measure')::int,
      (unit.value ->> 'end_measure')::int,
      (unit.value ->> 'navigation_shortcut_id')::uuid,
      (unit.value ->> 'piece_file_toc_entry_id')::uuid,
      NULLIF(btrim(unit.value ->> 'label'), '')
    FROM jsonb_array_elements(p_units) WITH ORDINALITY AS unit(value, ordinality);

    v_results := v_results || jsonb_build_object('event_id', v_event_id, 'status', 'added');
  END LOOP;

  RETURN v_results;
END;
$$;
