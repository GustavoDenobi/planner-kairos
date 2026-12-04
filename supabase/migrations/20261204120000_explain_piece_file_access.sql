-- Por que o usuário atual não abre este arquivo da obra?
--
-- O leitor chama esta função quando a partitura não carrega, para mostrar ao
-- músico o motivo real em vez de "arquivo não encontrado". Segue a mesma ordem
-- de can_access_piece_file / can_see_piece / piece_file_lesson_locked e devolve
-- um código por linha:
--
--   ok                     acesso liberado (a falha foi técnica, não de permissão)
--   not_authenticated      sessão expirada / sem login
--   file_not_found         o arquivo não existe (mais) nesta obra
--   not_member             o usuário não é membro da organização
--   piece_deleted          a obra foi removida
--   no_musician_profile    a conta não está ligada a um cadastro de músico
--   piece_without_audience a obra não foi compartilhada com ninguém
--   not_in_audience        a obra não foi compartilhada com os grupos do usuário
--   piece_other_parts      a obra é restrita a partes que o usuário não tem
--   file_without_part      o arquivo não tem parte e o escopo é "só minhas partes"
--   no_part_assigned       o usuário não tem parte definida
--   file_other_parts       o arquivo é de outras partes
--   lesson_locked          liberação gradual: a lição ainda não foi liberada
--
-- file_part_names: partes do arquivo (ou da obra, em piece_other_parts).
-- my_part_names: partes do usuário na organização.
-- Só membros da organização recebem nomes de partes.

CREATE OR REPLACE FUNCTION explain_piece_file_access(
  p_organization_id UUID,
  p_piece_id UUID,
  p_piece_file_id UUID
)
RETURNS TABLE (
  reason TEXT,
  file_part_names TEXT[],
  my_part_names TEXT[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_file piece_files%ROWTYPE;
  v_piece pieces%ROWTYPE;
  v_uid UUID := auth.uid();
BEGIN
  file_part_names := ARRAY[]::TEXT[];
  my_part_names := ARRAY[]::TEXT[];

  IF v_uid IS NULL THEN
    reason := 'not_authenticated';
    RETURN NEXT;
    RETURN;
  END IF;

  IF NOT is_org_member(p_organization_id) THEN
    reason := 'not_member';
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT * INTO v_file
  FROM piece_files
  WHERE id = p_piece_file_id
    AND organization_id = p_organization_id
    AND piece_id = p_piece_id;

  IF NOT FOUND THEN
    reason := 'file_not_found';
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT * INTO v_piece FROM pieces WHERE id = v_file.piece_id;

  IF can_access_piece_file(v_file.id) THEN
    IF piece_file_lesson_locked(v_file.id) THEN
      reason := 'lesson_locked';
    ELSE
      reason := 'ok';
    END IF;
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_piece.deleted_at IS NOT NULL THEN
    reason := 'piece_deleted';
    RETURN NEXT;
    RETURN;
  END IF;

  my_part_names := COALESCE((
    SELECT array_agg(DISTINCT p.name ORDER BY p.name)
    FROM assignments a
    INNER JOIN musicians m ON m.id = a.musician_id
    INNER JOIN parts p ON p.id = a.part_id
    WHERE a.organization_id = v_file.organization_id
      AND m.user_id = v_uid
  ), ARRAY[]::TEXT[]);

  IF NOT EXISTS (
    SELECT 1 FROM musicians m
    WHERE m.organization_id = v_file.organization_id
      AND m.user_id = v_uid
  ) THEN
    reason := 'no_musician_profile';
    RETURN NEXT;
    RETURN;
  END IF;

  IF NOT piece_has_audience(v_piece.id) THEN
    reason := 'piece_without_audience';
    RETURN NEXT;
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM piece_musicians pm
    INNER JOIN musicians m ON m.id = pm.musician_id
    WHERE pm.piece_id = v_piece.id
      AND m.user_id = v_uid
  ) AND NOT EXISTS (
    SELECT 1
    FROM piece_groups pg
    INNER JOIN assignments a ON a.group_id = pg.group_id
    INNER JOIN musicians m ON m.id = a.musician_id
    WHERE pg.piece_id = v_piece.id
      AND m.user_id = v_uid
  ) THEN
    reason := 'not_in_audience';
    RETURN NEXT;
    RETURN;
  END IF;

  IF piece_has_part_restrictions(v_piece.id)
    AND NOT is_group_writer_for_piece(v_piece.id)
    AND NOT user_matches_piece_parts(v_piece.id) THEN
    reason := 'piece_other_parts';
    file_part_names := COALESCE((
      SELECT array_agg(DISTINCT p.name ORDER BY p.name)
      FROM piece_part_links ppl
      INNER JOIN parts p ON p.id = ppl.part_id
      WHERE ppl.piece_id = v_piece.id
    ), ARRAY[]::TEXT[]);
    RETURN NEXT;
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM piece_file_part_links WHERE piece_file_id = v_file.id
  ) THEN
    reason := 'file_without_part';
    RETURN NEXT;
    RETURN;
  END IF;

  file_part_names := COALESCE((
    SELECT array_agg(DISTINCT p.name ORDER BY p.name)
    FROM piece_file_part_links pfpl
    INNER JOIN parts p ON p.id = pfpl.part_id
    WHERE pfpl.piece_file_id = v_file.id
  ), ARRAY[]::TEXT[]);

  IF cardinality(my_part_names) = 0 THEN
    reason := 'no_part_assigned';
  ELSE
    reason := 'file_other_parts';
  END IF;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION explain_piece_file_access(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION explain_piece_file_access(UUID, UUID, UUID)
  TO anon, authenticated, service_role;
