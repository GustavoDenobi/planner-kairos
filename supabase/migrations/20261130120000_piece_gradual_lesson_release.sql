-- Liberação gradual de lições (content dripping) para métodos.
--
-- Com a liberação gradual ligada na obra, o aluno só abre as lições que o
-- professor liberou. A sequência de lições da obra é: para cada partitura (na
-- ordem dos arquivos), cada entrada do sumário é uma lição; uma partitura sem
-- sumário conta como uma lição inteira.
--
-- O progresso é um marcador cumulativo ("liberado até a lição N") por aluno ou
-- por grupo. O aluno vê o maior valor entre o inicial da obra, o seu e o dos
-- grupos de que faz parte. Admins e professores/regentes de grupos da obra
-- veem tudo.
--
-- Partituras sem sumário que ainda não foram liberadas ficam bloqueadas também
-- no storage (o link assinado não é gerado). Partituras com sumário são
-- bloqueadas por página no leitor.

ALTER TABLE pieces
  ADD COLUMN gradual_release_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN gradual_release_initial_lessons INT NOT NULL DEFAULT 1
    CHECK (gradual_release_initial_lessons >= 0);

CREATE TABLE piece_lesson_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  piece_id UUID NOT NULL REFERENCES pieces (id) ON DELETE CASCADE,
  musician_id UUID REFERENCES musicians (id) ON DELETE CASCADE,
  group_id UUID REFERENCES groups (id) ON DELETE CASCADE,
  released_count INT NOT NULL CHECK (released_count >= 0),
  updated_by UUID REFERENCES auth.users (id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT piece_lesson_releases_target_check CHECK (
    (musician_id IS NULL) <> (group_id IS NULL)
  )
);

CREATE UNIQUE INDEX piece_lesson_releases_piece_musician_idx
  ON piece_lesson_releases (piece_id, musician_id)
  WHERE musician_id IS NOT NULL;

CREATE UNIQUE INDEX piece_lesson_releases_piece_group_idx
  ON piece_lesson_releases (piece_id, group_id)
  WHERE group_id IS NOT NULL;

CREATE TRIGGER piece_lesson_releases_updated_at
  BEFORE UPDATE ON piece_lesson_releases
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION check_piece_lesson_release_org()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_piece_org UUID;
  v_target_org UUID;
BEGIN
  SELECT organization_id INTO v_piece_org FROM pieces WHERE id = NEW.piece_id;
  IF v_piece_org IS NULL OR v_piece_org <> NEW.organization_id THEN
    RAISE EXCEPTION 'piece_lesson_release_org_mismatch';
  END IF;

  IF NEW.musician_id IS NOT NULL THEN
    SELECT organization_id INTO v_target_org FROM musicians WHERE id = NEW.musician_id;
  ELSE
    SELECT organization_id INTO v_target_org FROM groups WHERE id = NEW.group_id;
  END IF;

  IF v_target_org IS NULL OR v_target_org <> NEW.organization_id THEN
    RAISE EXCEPTION 'piece_lesson_release_org_mismatch';
  END IF;

  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

CREATE TRIGGER piece_lesson_releases_check_org
  BEFORE INSERT OR UPDATE ON piece_lesson_releases
  FOR EACH ROW EXECUTE FUNCTION check_piece_lesson_release_org();

-- Quem libera lições: admins/owners e professores/regentes de grupos da obra.
CREATE OR REPLACE FUNCTION can_manage_piece_lesson_releases(p_piece_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM pieces p
    WHERE p.id = p_piece_id
      AND (
        has_org_role(p.organization_id, ARRAY['owner', 'admin']::access_role[])
        OR is_group_writer_for_piece(p.id)
      )
  );
$$;

-- Quantas lições o usuário atual tem liberadas nesta obra.
CREATE OR REPLACE FUNCTION my_released_lesson_count(p_piece_id UUID)
RETURNS INT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT GREATEST(
    p.gradual_release_initial_lessons,
    COALESCE((
      SELECT MAX(r.released_count)
      FROM piece_lesson_releases r
      WHERE r.piece_id = p.id
        AND (
          r.musician_id = my_musician_id(p.organization_id)
          OR r.group_id IN (
            SELECT a.group_id
            FROM assignments a
            INNER JOIN musicians m ON m.id = a.musician_id
            WHERE a.organization_id = p.organization_id
              AND m.user_id = auth.uid()
          )
        )
    ), 0)
  )
  FROM pieces p
  WHERE p.id = p_piece_id;
$$;

-- A partitura inteira (sem sumário) ainda não foi liberada para o usuário atual.
-- Partituras com sumário nunca são bloqueadas aqui: o leitor bloqueia por página.
CREATE OR REPLACE FUNCTION piece_file_lesson_locked(p_piece_file_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_file piece_files%ROWTYPE;
  v_enabled BOOLEAN;
  v_lesson_index INT;
BEGIN
  SELECT * INTO v_file FROM piece_files WHERE id = p_piece_file_id;
  IF NOT FOUND OR v_file.kind <> 'score' THEN
    RETURN false;
  END IF;

  SELECT gradual_release_enabled INTO v_enabled FROM pieces WHERE id = v_file.piece_id;
  IF NOT COALESCE(v_enabled, false) THEN
    RETURN false;
  END IF;

  IF can_manage_piece_lesson_releases(v_file.piece_id) THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM piece_file_toc_entries WHERE piece_file_id = v_file.id
  ) THEN
    RETURN false;
  END IF;

  -- Índice (0-based) da lição: soma das lições das partituras anteriores.
  SELECT COALESCE(SUM(GREATEST(1, (
    SELECT COUNT(*)::INT FROM piece_file_toc_entries t WHERE t.piece_file_id = pf.id
  ))), 0)::INT
  INTO v_lesson_index
  FROM piece_files pf
  WHERE pf.piece_id = v_file.piece_id
    AND pf.kind = 'score'
    AND (pf.sort_order, pf.id) < (v_file.sort_order, v_file.id);

  RETURN v_lesson_index >= COALESCE(my_released_lesson_count(v_file.piece_id), 0);
END;
$$;

ALTER TABLE piece_lesson_releases ENABLE ROW LEVEL SECURITY;

CREATE POLICY piece_lesson_releases_select ON piece_lesson_releases
  FOR SELECT TO authenticated
  USING (
    can_manage_piece_lesson_releases(piece_id)
    OR musician_id = my_musician_id(organization_id)
    OR group_id IN (
      SELECT a.group_id
      FROM assignments a
      INNER JOIN musicians m ON m.id = a.musician_id
      WHERE a.organization_id = piece_lesson_releases.organization_id
        AND m.user_id = auth.uid()
    )
  );

CREATE POLICY piece_lesson_releases_insert ON piece_lesson_releases
  FOR INSERT TO authenticated
  WITH CHECK (can_manage_piece_lesson_releases(piece_id));

CREATE POLICY piece_lesson_releases_update ON piece_lesson_releases
  FOR UPDATE TO authenticated
  USING (can_manage_piece_lesson_releases(piece_id))
  WITH CHECK (can_manage_piece_lesson_releases(piece_id));

CREATE POLICY piece_lesson_releases_delete ON piece_lesson_releases
  FOR DELETE TO authenticated
  USING (can_manage_piece_lesson_releases(piece_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON piece_lesson_releases
  TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION can_manage_piece_lesson_releases(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION my_released_lesson_count(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION piece_file_lesson_locked(UUID) TO authenticated, service_role;

-- Storage: partitura sem sumário ainda não liberada não gera link assinado.
DROP POLICY IF EXISTS org_assets_select_member ON storage.objects;

CREATE POLICY org_assets_select_member ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'org-assets'
    AND is_org_member(storage_org_id_from_path(name))
    AND (
      name NOT LIKE storage_org_id_from_path(name)::TEXT || '/pieces/%'
      OR (
        can_access_piece_file(storage_piece_file_id_from_path(name))
        AND NOT piece_file_lesson_locked(storage_piece_file_id_from_path(name))
      )
    )
    AND (
      name NOT LIKE storage_org_id_from_path(name)::TEXT || '/practice/%'
      OR can_read_practice_storage_object(name)
    )
  );
