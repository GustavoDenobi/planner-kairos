-- A obra vinculada a uma parte vale para todos os arquivos dela: quem tem
-- atribuição numa parte da obra abre qualquer partitura ou áudio da obra,
-- independente do vínculo de parte de cada arquivo.

CREATE OR REPLACE FUNCTION can_access_piece_file(p_piece_file_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_file piece_files%ROWTYPE;
  v_access RECORD;
BEGIN
  SELECT * INTO v_file FROM piece_files WHERE id = p_piece_file_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF has_org_role(v_file.organization_id, ARRAY['owner', 'admin']::access_role[]) THEN
    RETURN true;
  END IF;

  IF v_file.kind = 'audio' THEN
    SELECT * INTO v_access
    FROM resolve_piece_audio_access(v_file.piece_id)
    LIMIT 1;
  ELSE
    SELECT * INTO v_access
    FROM resolve_piece_file_access(v_file.piece_id)
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_access.scope = 'all_files' THEN
    RETURN true;
  END IF;

  IF piece_has_part_restrictions(v_file.piece_id)
    AND user_matches_piece_parts(v_file.piece_id) THEN
    RETURN true;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM piece_file_part_links WHERE piece_file_id = p_piece_file_id
  ) THEN
    IF is_group_writer_for_piece(v_file.piece_id) THEN
      RETURN true;
    END IF;

    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM piece_file_part_links pfpl
    INNER JOIN assignments a
      ON a.part_id = pfpl.part_id
      AND a.organization_id = v_file.organization_id
    INNER JOIN musicians m ON m.id = a.musician_id
    WHERE pfpl.piece_file_id = p_piece_file_id
      AND m.user_id = auth.uid()
  );
END;
$$;
