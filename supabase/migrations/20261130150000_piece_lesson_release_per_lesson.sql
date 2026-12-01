-- Liberação gradual: de contador cumulativo para liberação por lição.
--
-- Cada linha libera UMA lição para um aluno ou um grupo, com data e autor.
-- Uma lição é uma entrada do sumário (toc_entry_id) ou uma partitura inteira
-- sem sumário (toc_entry_id nulo). O aluno tem a lição se ela foi liberada
-- para ele ou para um dos grupos dele.
--
-- Substitui o modelo de 20261130120000 (marcador "liberado até N" e lições
-- iniciais), que ainda não chegou a ser usado.

DROP POLICY IF EXISTS org_assets_select_member ON storage.objects;

DROP FUNCTION IF EXISTS piece_file_lesson_locked(UUID);
DROP FUNCTION IF EXISTS my_released_lesson_count(UUID);
DROP TABLE IF EXISTS piece_lesson_releases;
DROP FUNCTION IF EXISTS check_piece_lesson_release_org();

ALTER TABLE pieces DROP COLUMN IF EXISTS gradual_release_initial_lessons;

CREATE TABLE piece_lesson_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  piece_id UUID NOT NULL REFERENCES pieces (id) ON DELETE CASCADE,
  musician_id UUID REFERENCES musicians (id) ON DELETE CASCADE,
  group_id UUID REFERENCES groups (id) ON DELETE CASCADE,
  piece_file_id UUID NOT NULL REFERENCES piece_files (id) ON DELETE CASCADE,
  toc_entry_id UUID REFERENCES piece_file_toc_entries (id) ON DELETE CASCADE,
  released_by UUID REFERENCES auth.users (id) ON DELETE SET NULL DEFAULT auth.uid(),
  released_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT piece_lesson_releases_target_check CHECK (
    (musician_id IS NULL) <> (group_id IS NULL)
  ),
  CONSTRAINT piece_lesson_releases_unique
    UNIQUE NULLS NOT DISTINCT (piece_id, musician_id, group_id, piece_file_id, toc_entry_id)
);

CREATE INDEX piece_lesson_releases_piece_idx ON piece_lesson_releases (piece_id);
CREATE INDEX piece_lesson_releases_file_idx ON piece_lesson_releases (piece_file_id);

CREATE OR REPLACE FUNCTION check_piece_lesson_release_org()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_piece_org UUID;
  v_target_org UUID;
  v_file_piece UUID;
  v_toc_file UUID;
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

  SELECT piece_id INTO v_file_piece FROM piece_files WHERE id = NEW.piece_file_id;
  IF v_file_piece IS NULL OR v_file_piece <> NEW.piece_id THEN
    RAISE EXCEPTION 'piece_lesson_release_file_mismatch';
  END IF;

  IF NEW.toc_entry_id IS NOT NULL THEN
    SELECT piece_file_id INTO v_toc_file FROM piece_file_toc_entries WHERE id = NEW.toc_entry_id;
    IF v_toc_file IS NULL OR v_toc_file <> NEW.piece_file_id THEN
      RAISE EXCEPTION 'piece_lesson_release_toc_mismatch';
    END IF;
  END IF;

  NEW.released_by := auth.uid();
  NEW.released_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER piece_lesson_releases_check_org
  BEFORE INSERT ON piece_lesson_releases
  FOR EACH ROW EXECUTE FUNCTION check_piece_lesson_release_org();

-- A lição foi liberada para o usuário atual (direto ou por um grupo dele).
CREATE OR REPLACE FUNCTION is_lesson_released_to_me(
  p_piece_file_id UUID,
  p_toc_entry_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM piece_lesson_releases r
    WHERE r.piece_file_id = p_piece_file_id
      AND r.toc_entry_id IS NOT DISTINCT FROM p_toc_entry_id
      AND (
        r.musician_id = my_musician_id(r.organization_id)
        OR r.group_id IN (
          SELECT a.group_id
          FROM assignments a
          INNER JOIN musicians m ON m.id = a.musician_id
          WHERE a.organization_id = r.organization_id
            AND m.user_id = auth.uid()
        )
      )
  );
$$;

-- Partitura inteira (sem sumário) ainda não liberada para o usuário atual.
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

  IF EXISTS (SELECT 1 FROM piece_file_toc_entries WHERE piece_file_id = v_file.id) THEN
    RETURN false;
  END IF;

  RETURN NOT is_lesson_released_to_me(v_file.id, NULL);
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

CREATE POLICY piece_lesson_releases_delete ON piece_lesson_releases
  FOR DELETE TO authenticated
  USING (can_manage_piece_lesson_releases(piece_id));

GRANT SELECT, INSERT, DELETE ON piece_lesson_releases TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION is_lesson_released_to_me(UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION piece_file_lesson_locked(UUID) TO authenticated, service_role;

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
