-- Desempenho das policies de RLS (relatório Query Performance do Supabase).
--
-- 1. Índices que faltavam: assignments.group_id (usado nas listas por grupo e
--    dentro de can_see_event / is_teacher_of_group / musician_in_teacher_groups),
--    musicians.user_id e memberships.user_id.
-- 2. As policies chamavam is_org_member()/has_org_role() a cada linha. Agora
--    comparam organization_id com a lista de orgs do usuário, calculada uma vez
--    por query: organization_id = ANY ((SELECT auth_member_org_ids())::UUID[]).
-- 3. Policies FOR ALL de escrita também valem para SELECT e eram avaliadas em
--    toda leitura. Foram separadas em INSERT / UPDATE / DELETE. Onde a policy de
--    escrita de admin dava leitura, o SELECT ganha o atalho de admin na frente,
--    então a visibilidade continua a mesma.
-- 4. musicians_select_event_participant nunca liberava linha nenhuma: o "id" da
--    subquery resolvia para event_musicians.id (em.musician_id = em.id), e ela
--    percorria event_musicians inteira a cada músico lido. Foi removida; as
--    demais policies de leitura de musicians viraram uma só, com as checagens
--    baratas primeiro.

-- Índices ---------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS assignments_group_id_idx ON assignments (group_id);
CREATE INDEX IF NOT EXISTS musicians_user_id_idx ON musicians (user_id);
CREATE INDEX IF NOT EXISTS memberships_user_id_idx ON memberships (user_id);

-- Orgs do usuário, calculadas uma vez por query -------------------------------

CREATE OR REPLACE FUNCTION auth_member_org_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN is_platform_admin() THEN ARRAY(SELECT o.id FROM organizations o)
    ELSE ARRAY(
      SELECT m.organization_id
      FROM memberships m
      WHERE m.user_id = auth.uid()
    )
  END;
$$;

CREATE OR REPLACE FUNCTION auth_admin_org_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN is_platform_admin() THEN ARRAY(SELECT o.id FROM organizations o)
    ELSE ARRAY(
      SELECT m.organization_id
      FROM memberships m
      WHERE m.user_id = auth.uid()
        AND m.access_role IN ('owner', 'admin')
    )
  END;
$$;

REVOKE ALL ON FUNCTION auth_member_org_ids() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION auth_admin_org_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION auth_member_org_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth_admin_org_ids() TO authenticated, service_role;

-- O atalho de admin nas tabelas filhas de eventos usa o organization_id da
-- própria linha. Ele só equivale a can_see_event se a linha e o evento forem da
-- mesma org.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM event_groups x JOIN events e ON e.id = x.event_id
    WHERE e.organization_id <> x.organization_id
  ) OR EXISTS (
    SELECT 1 FROM event_musicians x JOIN events e ON e.id = x.event_id
    WHERE e.organization_id <> x.organization_id
  ) OR EXISTS (
    SELECT 1 FROM program_items x JOIN events e ON e.id = x.event_id
    WHERE e.organization_id <> x.organization_id
  ) THEN
    RAISE EXCEPTION 'Linhas de event_groups/event_musicians/program_items com organization_id diferente do evento';
  END IF;
END $$;

-- Tabelas "membro lê, admin escreve" ------------------------------------------

DROP POLICY IF EXISTS assignments_select_member ON assignments;
DROP POLICY IF EXISTS assignments_write_admin ON assignments;
CREATE POLICY assignments_select_member ON assignments
  FOR SELECT TO authenticated
  USING (organization_id = ANY ((SELECT auth_member_org_ids())::UUID[]));
CREATE POLICY assignments_insert_admin ON assignments
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY assignments_update_admin ON assignments
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY assignments_delete_admin ON assignments
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS groups_select_member ON groups;
DROP POLICY IF EXISTS groups_write_admin ON groups;
CREATE POLICY groups_select_member ON groups
  FOR SELECT TO authenticated
  USING (organization_id = ANY ((SELECT auth_member_org_ids())::UUID[]));
CREATE POLICY groups_insert_admin ON groups
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY groups_update_admin ON groups
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY groups_delete_admin ON groups
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS sections_select_member ON sections;
DROP POLICY IF EXISTS sections_write_admin ON sections;
CREATE POLICY sections_select_member ON sections
  FOR SELECT TO authenticated
  USING (organization_id = ANY ((SELECT auth_member_org_ids())::UUID[]));
CREATE POLICY sections_insert_admin ON sections
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY sections_update_admin ON sections
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY sections_delete_admin ON sections
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS parts_select_member ON parts;
DROP POLICY IF EXISTS parts_write_admin ON parts;
CREATE POLICY parts_select_member ON parts
  FOR SELECT TO authenticated
  USING (organization_id = ANY ((SELECT auth_member_org_ids())::UUID[]));
CREATE POLICY parts_insert_admin ON parts
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY parts_update_admin ON parts
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY parts_delete_admin ON parts
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS event_types_select_member ON event_types;
DROP POLICY IF EXISTS event_types_write_admin ON event_types;
CREATE POLICY event_types_select_member ON event_types
  FOR SELECT TO authenticated
  USING (organization_id = ANY ((SELECT auth_member_org_ids())::UUID[]));
CREATE POLICY event_types_insert_admin ON event_types
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY event_types_update_admin ON event_types
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY event_types_delete_admin ON event_types
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS piece_categories_select_member ON piece_categories;
DROP POLICY IF EXISTS piece_categories_write_admin ON piece_categories;
CREATE POLICY piece_categories_select_member ON piece_categories
  FOR SELECT TO authenticated
  USING (organization_id = ANY ((SELECT auth_member_org_ids())::UUID[]));
CREATE POLICY piece_categories_insert_admin ON piece_categories
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY piece_categories_update_admin ON piece_categories
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY piece_categories_delete_admin ON piece_categories
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

-- Músicos ---------------------------------------------------------------------

DROP POLICY IF EXISTS musicians_select_admin ON musicians;
DROP POLICY IF EXISTS musicians_select_own ON musicians;
DROP POLICY IF EXISTS musicians_select_teacher_group ON musicians;
DROP POLICY IF EXISTS musicians_select_event_participant ON musicians;
DROP POLICY IF EXISTS musicians_update_admin ON musicians;
DROP POLICY IF EXISTS musicians_delete_admin ON musicians;

-- OR avalia da esquerda para a direita e para no primeiro verdadeiro: admins e
-- o próprio músico não chegam a chamar musician_in_teacher_groups.
CREATE POLICY musicians_select_visible ON musicians
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR (
      user_id = (SELECT auth.uid())
      AND organization_id = ANY ((SELECT auth_member_org_ids())::UUID[])
    )
    OR musician_in_teacher_groups(organization_id, id)
  );
CREATE POLICY musicians_update_admin ON musicians
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY musicians_delete_admin ON musicians
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

-- Eventos ---------------------------------------------------------------------

DROP POLICY IF EXISTS events_select_visible ON events;
CREATE POLICY events_select_visible ON events
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_member_org_ids())::UUID[])
    AND (
      organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
      OR created_by = (SELECT auth.uid())
      OR EXISTS (
        SELECT 1
        FROM event_musicians em
        INNER JOIN musicians m ON m.id = em.musician_id
        WHERE em.event_id = events.id
          AND m.user_id = (SELECT auth.uid())
      )
      OR EXISTS (
        SELECT 1
        FROM event_groups eg
        INNER JOIN assignments a ON a.group_id = eg.group_id
        INNER JOIN musicians m ON m.id = a.musician_id
        WHERE eg.event_id = events.id
          AND m.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS event_groups_select_visible ON event_groups;
CREATE POLICY event_groups_select_visible ON event_groups
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR can_see_event(event_id)
  );

DROP POLICY IF EXISTS event_musicians_select_visible ON event_musicians;
CREATE POLICY event_musicians_select_visible ON event_musicians
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR can_see_event(event_id)
  );

-- can_write_event implica can_see_event, então separar o FOR ALL não muda quem lê.
DROP POLICY IF EXISTS program_items_select_visible ON program_items;
DROP POLICY IF EXISTS program_items_write_writer ON program_items;
CREATE POLICY program_items_select_visible ON program_items
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR can_see_event(event_id)
  );
CREATE POLICY program_items_insert_writer ON program_items
  FOR INSERT TO authenticated
  WITH CHECK (can_write_event(event_id));
CREATE POLICY program_items_update_writer ON program_items
  FOR UPDATE TO authenticated
  USING (can_write_event(event_id))
  WITH CHECK (can_write_event(event_id));
CREATE POLICY program_items_delete_writer ON program_items
  FOR DELETE TO authenticated
  USING (can_write_event(event_id));

-- Repertório: a policy FOR ALL de admin dava leitura; o atalho de admin no
-- SELECT mantém isso. -----------------------------------------------------------

DROP POLICY IF EXISTS pieces_select_visible ON pieces;
DROP POLICY IF EXISTS pieces_write_admin ON pieces;
CREATE POLICY pieces_select_visible ON pieces
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR can_see_piece(id)
  );
CREATE POLICY pieces_insert_admin ON pieces
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY pieces_update_admin ON pieces
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY pieces_delete_admin ON pieces
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS piece_groups_select_visible ON piece_groups;
DROP POLICY IF EXISTS piece_groups_write_admin ON piece_groups;
CREATE POLICY piece_groups_select_visible ON piece_groups
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR can_see_piece(piece_id)
  );
CREATE POLICY piece_groups_insert_admin ON piece_groups
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY piece_groups_update_admin ON piece_groups
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY piece_groups_delete_admin ON piece_groups
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS piece_files_select_visible ON piece_files;
DROP POLICY IF EXISTS piece_files_write_admin ON piece_files;
CREATE POLICY piece_files_select_visible ON piece_files
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR can_access_piece_file(id)
  );
CREATE POLICY piece_files_insert_admin ON piece_files
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY piece_files_update_admin ON piece_files
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY piece_files_delete_admin ON piece_files
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS piece_file_part_links_select_visible ON piece_file_part_links;
DROP POLICY IF EXISTS piece_file_part_links_write_admin ON piece_file_part_links;
CREATE POLICY piece_file_part_links_select_visible ON piece_file_part_links
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR can_access_piece_file(piece_file_id)
  );
CREATE POLICY piece_file_part_links_insert_admin ON piece_file_part_links
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY piece_file_part_links_update_admin ON piece_file_part_links
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY piece_file_part_links_delete_admin ON piece_file_part_links
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

DROP POLICY IF EXISTS piece_file_toc_entries_select ON piece_file_toc_entries;
CREATE POLICY piece_file_toc_entries_select ON piece_file_toc_entries
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_member_org_ids())::UUID[])
    AND can_access_piece_file(piece_file_id)
  );

DROP POLICY IF EXISTS piece_file_annotations_select ON piece_file_annotations;
CREATE POLICY piece_file_annotations_select ON piece_file_annotations
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_member_org_ids())::UUID[])
    AND (
      (layer = 'personal' AND author_user_id = (SELECT auth.uid()))
      OR (layer = 'section' AND is_in_section(organization_id, section_id))
      OR (layer = 'directed' AND can_see_annotation_set(annotation_set_id))
    )
  );

DROP POLICY IF EXISTS reading_playlist_items_select ON reading_playlist_items;
CREATE POLICY reading_playlist_items_select ON reading_playlist_items
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_member_org_ids())::UUID[])
    AND EXISTS (
      SELECT 1
      FROM reading_playlists p
      WHERE p.id = reading_playlist_items.playlist_id
        AND p.owner_user_id = (SELECT auth.uid())
    )
  );
