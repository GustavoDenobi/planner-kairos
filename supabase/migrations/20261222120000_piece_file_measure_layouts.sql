-- Compassos de uma partitura, compartilhados com quem acessa o arquivo: o que o processamento
-- achou (sistemas e barras) e os ajustes à mão (divisões, barras, andamentos e saltos). Uma linha por arquivo: os saltos ligam páginas diferentes, então
-- tudo muda junto. Quem edita o sumário edita os ajustes.

CREATE TABLE piece_file_measure_layouts (
  piece_file_id UUID PRIMARY KEY REFERENCES piece_files (id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  layout JSONB NOT NULL
    CHECK (jsonb_typeof(layout) = 'object' AND octet_length(layout::TEXT) <= 2000000),
  -- Sobe a cada gravação; quem grava informa a revisão de que partiu.
  revision INT NOT NULL DEFAULT 1,
  updated_by UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX piece_file_measure_layouts_org_idx
  ON piece_file_measure_layouts (organization_id);

-- Arquivo, organização, revisão e autoria são definidos aqui, não por quem grava.
CREATE OR REPLACE FUNCTION set_piece_file_measure_layout_meta()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_file_org UUID;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.piece_file_id := OLD.piece_file_id;
    NEW.organization_id := OLD.organization_id;
    NEW.created_at := OLD.created_at;
    NEW.revision := OLD.revision;
    -- Excluir o usuário só limpa a autoria (ON DELETE SET NULL): não é um ajuste novo.
    IF NEW.layout IS NOT DISTINCT FROM OLD.layout
      AND NEW.updated_by IS NULL
      AND OLD.updated_by IS NOT NULL
    THEN
      NEW.updated_at := OLD.updated_at;
      RETURN NEW;
    END IF;
    NEW.revision := OLD.revision + 1;
  ELSE
    SELECT organization_id INTO v_file_org FROM piece_files WHERE id = NEW.piece_file_id;
    IF v_file_org IS NULL THEN
      RAISE EXCEPTION 'piece_file_measure_layout_invalid_reference';
    END IF;
    IF v_file_org <> NEW.organization_id THEN
      RAISE EXCEPTION 'piece_file_measure_layout_org_mismatch';
    END IF;
    NEW.created_at := now();
    NEW.revision := 1;
  END IF;

  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER piece_file_measure_layouts_meta
  BEFORE INSERT OR UPDATE ON piece_file_measure_layouts
  FOR EACH ROW EXECUTE FUNCTION set_piece_file_measure_layout_meta();

ALTER TABLE piece_file_measure_layouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY piece_file_measure_layouts_select ON piece_file_measure_layouts
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_member_org_ids())::UUID[])
    AND can_access_piece_file(piece_file_id)
  );

CREATE POLICY piece_file_measure_layouts_insert ON piece_file_measure_layouts
  FOR INSERT TO authenticated
  WITH CHECK (can_manage_piece_file_toc_entries(piece_file_id));

CREATE POLICY piece_file_measure_layouts_update ON piece_file_measure_layouts
  FOR UPDATE TO authenticated
  USING (can_manage_piece_file_toc_entries(piece_file_id))
  WITH CHECK (can_manage_piece_file_toc_entries(piece_file_id));

GRANT SELECT, INSERT, UPDATE ON piece_file_measure_layouts TO authenticated;
GRANT ALL ON piece_file_measure_layouts TO service_role;
