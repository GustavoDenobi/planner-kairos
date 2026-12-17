-- Fotos de instrumentos e de empréstimos.
--
-- Arquivos no bucket privado org-assets em
--   {org_id}/instruments/{instrument_id}/{photo_id}.jpg
-- O cliente reduz e converte para JPEG antes de enviar (cabe no PDF do empréstimo).
--
-- Etapas (stage):
--   catalog   foto do instrumento no acervo (sem empréstimo)
--   checkout  estado na entrega; travada depois do aceite (faz parte do que o músico aceitou)
--   return    estado na devolução
--
-- Fluxo de envio: o admin insere a linha (o gatilho confere a cota com byte_size), depois envia
-- o arquivo no caminho da linha. A policy de INSERT no storage exige a linha. Se o envio falhar,
-- o cliente apaga a linha.
--
-- Cota: o uso de armazenamento já é a soma dos objetos em {org_id}/. As fotos entram numa
-- categoria própria do detalhamento ("instrument_photos").

CREATE TYPE instrument_photo_stage AS ENUM ('catalog', 'checkout', 'return');

CREATE TABLE instrument_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  instrument_id UUID NOT NULL REFERENCES instruments (id) ON DELETE CASCADE,
  loan_id UUID REFERENCES instrument_loans (id) ON DELETE CASCADE,
  stage instrument_photo_stage NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL CHECK (mime_type = 'image/jpeg'),
  byte_size BIGINT NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  width INT CHECK (width IS NULL OR width > 0),
  height INT CHECK (height IS NULL OR height > 0),
  created_by UUID DEFAULT auth.uid() REFERENCES profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT instrument_photos_stage_loan CHECK ((stage = 'catalog') = (loan_id IS NULL))
);

CREATE INDEX instrument_photos_instrument_idx ON instrument_photos (instrument_id, created_at);
CREATE INDEX instrument_photos_loan_idx ON instrument_photos (loan_id, created_at)
  WHERE loan_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Integridade e cota
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION instrument_photos_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_instrument instruments%ROWTYPE;
  v_loan instrument_loans%ROWTYPE;
BEGIN
  SELECT * INTO v_instrument FROM instruments WHERE id = NEW.instrument_id;
  IF v_instrument.id IS NULL OR v_instrument.organization_id <> NEW.organization_id THEN
    RAISE EXCEPTION 'instrument_photo_org_mismatch';
  END IF;

  IF NEW.storage_path <> NEW.organization_id::TEXT || '/instruments/' || NEW.instrument_id::TEXT
    || '/' || NEW.id::TEXT || '.jpg'
  THEN
    RAISE EXCEPTION 'instrument_photo_invalid_path';
  END IF;

  IF NEW.loan_id IS NOT NULL THEN
    SELECT * INTO v_loan FROM instrument_loans WHERE id = NEW.loan_id;
    IF v_loan.id IS NULL OR v_loan.instrument_id <> NEW.instrument_id THEN
      RAISE EXCEPTION 'instrument_photo_loan_mismatch';
    END IF;

    IF NEW.stage = 'checkout' AND v_loan.status <> 'pending_acceptance' THEN
      RAISE EXCEPTION 'instrument_photo_checkout_locked';
    END IF;

    IF NEW.stage = 'return' AND v_loan.status NOT IN ('active', 'returned') THEN
      RAISE EXCEPTION 'instrument_photo_return_not_allowed';
    END IF;
  END IF;

  -- O arquivo ainda não foi enviado: soma o tamanho declarado ao uso atual.
  PERFORM assert_org_plan_limit(NEW.organization_id, 'storage', NEW.byte_size);

  RETURN NEW;
END;
$$;

CREATE TRIGGER instrument_photos_before_insert
  BEFORE INSERT ON instrument_photos
  FOR EACH ROW EXECUTE FUNCTION instrument_photos_before_insert();

-- Fotos da entrega fazem parte do que o músico aceitou: depois do aceite, não saem.
CREATE OR REPLACE FUNCTION instrument_photos_before_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Na cascata (organização apagada) o empréstimo já sumiu e o EXISTS não acha nada.
  IF OLD.stage = 'checkout'
    AND EXISTS (
      SELECT 1 FROM instrument_loans l
      WHERE l.id = OLD.loan_id AND l.status IN ('active', 'returned')
    )
  THEN
    RAISE EXCEPTION 'instrument_photo_checkout_locked';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER instrument_photos_before_delete
  BEFORE DELETE ON instrument_photos
  FOR EACH ROW EXECUTE FUNCTION instrument_photos_before_delete();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION can_see_instrument_photo(
  p_org_id UUID,
  p_instrument_id UUID,
  p_loan_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p_org_id = ANY (auth_admin_org_ids())
    OR (
      p_loan_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM instrument_loans l
        WHERE l.id = p_loan_id
          AND l.musician_id = ANY (auth_musician_ids())
      )
    )
    OR (
      p_loan_id IS NULL
      AND p_instrument_id = ANY (auth_instrument_loan_instrument_ids())
    );
$$;

ALTER TABLE instrument_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY instrument_photos_select_visible ON instrument_photos
  FOR SELECT TO authenticated
  USING (can_see_instrument_photo(organization_id, instrument_id, loan_id));
CREATE POLICY instrument_photos_insert_admin ON instrument_photos
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY instrument_photos_delete_admin ON instrument_photos
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

GRANT SELECT, INSERT, DELETE ON instrument_photos TO authenticated;

-- Capa do instrumento -----------------------------------------------------------
-- Uma foto do acervo pode ser a capa (miniatura na listagem). Sem capa escolhida, a UI usa a
-- foto do acervo mais antiga.

ALTER TABLE instrument_photos
  ADD COLUMN is_primary BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT instrument_photos_primary_catalog CHECK (NOT is_primary OR stage = 'catalog');

CREATE UNIQUE INDEX instrument_photos_one_primary_idx ON instrument_photos (instrument_id)
  WHERE is_primary;

CREATE OR REPLACE FUNCTION set_instrument_primary_photo(p_photo_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo instrument_photos%ROWTYPE;
BEGIN
  SELECT * INTO v_photo FROM instrument_photos WHERE id = p_photo_id;
  IF v_photo.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;
  IF NOT (v_photo.organization_id = ANY (auth_admin_org_ids())) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF v_photo.stage <> 'catalog' THEN
    RAISE EXCEPTION 'instrument_photo_not_catalog';
  END IF;

  UPDATE instrument_photos SET is_primary = false
  WHERE instrument_id = v_photo.instrument_id AND is_primary AND id <> p_photo_id;
  UPDATE instrument_photos SET is_primary = true WHERE id = p_photo_id;
END;
$$;

REVOKE ALL ON FUNCTION set_instrument_primary_photo(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_instrument_primary_photo(UUID) TO authenticated, service_role;

-- Storage --------------------------------------------------------------------

-- Admins enxergam todo arquivo de instrumentos da organização, mesmo sem linha: o DELETE do
-- Storage passa pela política de SELECT, e o arquivo é removido depois da linha.
CREATE OR REPLACE FUNCTION can_read_instrument_storage_object(p_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT storage_org_id_from_path(p_name) = ANY (auth_admin_org_ids())
    OR EXISTS (
      SELECT 1 FROM instrument_photos p
      WHERE p.storage_path = p_name
        AND can_see_instrument_photo(p.organization_id, p.instrument_id, p.loan_id)
    );
$$;

CREATE OR REPLACE FUNCTION can_upload_instrument_storage_object(p_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM instrument_photos p
    WHERE p.storage_path = p_name
      AND p.organization_id = ANY (auth_admin_org_ids())
  );
$$;

-- Arquivo de foto da entrega de empréstimo já aceito: não pode ser apagado nem sobrescrito.
CREATE OR REPLACE FUNCTION instrument_storage_object_locked(p_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM instrument_photos p
    INNER JOIN instrument_loans l ON l.id = p.loan_id
    WHERE p.storage_path = p_name
      AND p.stage = 'checkout'
      AND l.status IN ('active', 'returned')
  );
$$;

GRANT EXECUTE ON FUNCTION instrument_storage_object_locked(TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION can_see_instrument_photo(UUID, UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION can_read_instrument_storage_object(TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION can_upload_instrument_storage_object(TEXT) TO authenticated, service_role;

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
    AND (
      name NOT LIKE storage_org_id_from_path(name)::TEXT || '/instruments/%'
      OR can_read_instrument_storage_object(name)
    )
  );

CREATE POLICY org_assets_insert_instrument_photo ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'org-assets'
    AND name LIKE storage_org_id_from_path(name)::TEXT || '/instruments/%'
    AND can_upload_instrument_storage_object(name)
  );

DROP POLICY IF EXISTS org_assets_update_admin ON storage.objects;
CREATE POLICY org_assets_update_admin ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'org-assets'
    AND has_org_role(storage_org_id_from_path(name), ARRAY['owner', 'admin']::access_role[])
    AND NOT instrument_storage_object_locked(name)
  )
  WITH CHECK (
    bucket_id = 'org-assets'
    AND has_org_role(storage_org_id_from_path(name), ARRAY['owner', 'admin']::access_role[])
  );

DROP POLICY IF EXISTS org_assets_delete_admin ON storage.objects;
CREATE POLICY org_assets_delete_admin ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'org-assets'
    AND has_org_role(storage_org_id_from_path(name), ARRAY['owner', 'admin']::access_role[])
    AND NOT instrument_storage_object_locked(name)
  );

-- Detalhamento do armazenamento ---------------------------------------------------

CREATE OR REPLACE FUNCTION org_storage_breakdown_unchecked(p_org_id UUID)
RETURNS TABLE (category TEXT, bytes BIGINT, file_count INTEGER)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
  SELECT
    CASE
      WHEN pf.kind = 'score' THEN 'piece_score'
      WHEN pf.kind = 'audio' THEN 'piece_audio'
      WHEN split_part(o.name, '/', 2) = 'practice' THEN 'practice_audio'
      WHEN split_part(o.name, '/', 2) = 'instruments' THEN 'instrument_photos'
      WHEN split_part(o.name, '/', 2) = 'branding' THEN 'branding'
      ELSE 'other'
    END AS category,
    COALESCE(SUM((o.metadata->>'size')::BIGINT), 0)::BIGINT AS bytes,
    COUNT(*)::INTEGER AS file_count
  FROM storage.objects o
  LEFT JOIN piece_files pf
    ON pf.organization_id = p_org_id
   AND pf.storage_key = o.name
  WHERE o.bucket_id = 'org-assets'
    AND o.name LIKE p_org_id::TEXT || '/%'
  GROUP BY 1;
$$;

REVOKE ALL ON FUNCTION org_storage_breakdown_unchecked(UUID) FROM PUBLIC, anon, authenticated;
