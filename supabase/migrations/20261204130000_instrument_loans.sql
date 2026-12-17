-- Patrimônio de instrumentos e empréstimos a músicos (fase 1).
--
-- instruments              acervo físico da organização
-- instrument_loans         vínculo instrumento ↔ músico, com o termo congelado na criação
-- instrument_loan_acceptances  prova do aceite (digital pelo músico ou presencial, registrado por admin)
-- instrument_loan_terms    modelo de termo da organização (markdown com variáveis), versionado
--
-- O status "reservado"/"emprestado" do instrumento não é gravado: sai do empréstimo aberto.
-- instruments.status guarda só disponível / em manutenção / baixado.
--
-- Toda mudança de estado do empréstimo passa por RPC (SECURITY DEFINER). O cliente só lê.

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------

CREATE TYPE instrument_condition AS ENUM ('excellent', 'good', 'fair', 'needs_repair');
CREATE TYPE instrument_status AS ENUM ('available', 'maintenance', 'retired');
CREATE TYPE instrument_loan_status AS ENUM ('pending_acceptance', 'active', 'returned', 'cancelled');
CREATE TYPE instrument_loan_acceptance_method AS ENUM ('digital', 'in_person');

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

CREATE TABLE instruments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  part_id UUID REFERENCES parts (id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  asset_tag TEXT CHECK (asset_tag IS NULL OR char_length(btrim(asset_tag)) BETWEEN 1 AND 60),
  brand TEXT CHECK (brand IS NULL OR char_length(brand) <= 80),
  model TEXT CHECK (model IS NULL OR char_length(model) <= 80),
  serial_number TEXT CHECK (serial_number IS NULL OR char_length(serial_number) <= 80),
  size TEXT CHECK (size IS NULL OR char_length(size) <= 40),
  estimated_value NUMERIC(12, 2) CHECK (estimated_value IS NULL OR estimated_value >= 0),
  condition instrument_condition NOT NULL DEFAULT 'good',
  status instrument_status NOT NULL DEFAULT 'available',
  notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX instruments_org_asset_tag_idx
  ON instruments (organization_id, lower(btrim(asset_tag)))
  WHERE asset_tag IS NOT NULL;
CREATE INDEX instruments_org_idx ON instruments (organization_id);
CREATE INDEX instruments_part_idx ON instruments (part_id) WHERE part_id IS NOT NULL;

CREATE TRIGGER instruments_updated_at
  BEFORE UPDATE ON instruments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE instrument_loan_terms (
  organization_id UUID PRIMARY KEY REFERENCES organizations (id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  markdown TEXT NOT NULL CHECK (char_length(btrim(markdown)) BETWEEN 1 AND 20000),
  version INT NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_by UUID DEFAULT auth.uid() REFERENCES profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE instrument_loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  -- NO ACTION: o histórico (e a prova do aceite) não some junto com o instrumento.
  -- (NO ACTION e não RESTRICT: ao excluir a organização, a cascata apaga os dois.)
  instrument_id UUID NOT NULL REFERENCES instruments (id) ON DELETE NO ACTION,
  -- SET NULL + nome copiado: o histórico sobrevive à exclusão do músico.
  musician_id UUID REFERENCES musicians (id) ON DELETE SET NULL,
  musician_name_snapshot TEXT NOT NULL,
  status instrument_loan_status NOT NULL DEFAULT 'pending_acceptance',
  due_on DATE,
  checkout_condition instrument_condition NOT NULL,
  checkout_notes TEXT CHECK (checkout_notes IS NULL OR char_length(checkout_notes) <= 2000),
  -- Termo renderizado no momento da criação. É isso que o músico aceita.
  term_title TEXT NOT NULL,
  term_markdown TEXT NOT NULL,
  term_version INT NOT NULL,
  created_by UUID DEFAULT auth.uid() REFERENCES profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  activated_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ,
  returned_by UUID REFERENCES profiles (id) ON DELETE SET NULL,
  return_condition instrument_condition,
  return_notes TEXT CHECK (return_notes IS NULL OR char_length(return_notes) <= 2000),
  cancelled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT instrument_loans_active_has_date CHECK (
    status NOT IN ('active', 'returned') OR activated_at IS NOT NULL
  ),
  CONSTRAINT instrument_loans_returned_has_data CHECK (
    status <> 'returned' OR (returned_at IS NOT NULL AND return_condition IS NOT NULL)
  ),
  CONSTRAINT instrument_loans_cancelled_has_date CHECK (
    status <> 'cancelled' OR cancelled_at IS NOT NULL
  )
);

-- Um empréstimo aberto por instrumento.
CREATE UNIQUE INDEX instrument_loans_one_open_per_instrument_idx
  ON instrument_loans (instrument_id)
  WHERE status IN ('pending_acceptance', 'active');
CREATE INDEX instrument_loans_org_status_idx ON instrument_loans (organization_id, status);
CREATE INDEX instrument_loans_instrument_idx ON instrument_loans (instrument_id, created_at DESC);
CREATE INDEX instrument_loans_musician_idx ON instrument_loans (musician_id)
  WHERE musician_id IS NOT NULL;

CREATE TRIGGER instrument_loans_updated_at
  BEFORE UPDATE ON instrument_loans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE instrument_loan_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  loan_id UUID NOT NULL UNIQUE REFERENCES instrument_loans (id) ON DELETE CASCADE,
  method instrument_loan_acceptance_method NOT NULL,
  -- digital: o usuário do músico. in_person: null.
  accepted_by_user_id UUID REFERENCES profiles (id) ON DELETE SET NULL,
  -- Quem aceitou/assinou, por extenso (cópia).
  signer_name TEXT NOT NULL CHECK (char_length(btrim(signer_name)) BETWEEN 1 AND 160),
  -- in_person: o admin que registrou.
  registered_by UUID REFERENCES profiles (id) ON DELETE SET NULL,
  term_version INT NOT NULL,
  -- sha256 do título + texto aceitos (instrument_loan_term_hash).
  term_hash TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX instrument_loan_acceptances_org_idx ON instrument_loan_acceptances (organization_id);

-- ---------------------------------------------------------------------------
-- Integridade
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION instruments_check()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.organization_id <> OLD.organization_id THEN
    RAISE EXCEPTION 'instrument_org_immutable';
  END IF;

  NEW.name := btrim(NEW.name);
  NEW.asset_tag := NULLIF(btrim(COALESCE(NEW.asset_tag, '')), '');
  NEW.brand := NULLIF(btrim(COALESCE(NEW.brand, '')), '');
  NEW.model := NULLIF(btrim(COALESCE(NEW.model, '')), '');
  NEW.serial_number := NULLIF(btrim(COALESCE(NEW.serial_number, '')), '');
  NEW.size := NULLIF(btrim(COALESCE(NEW.size, '')), '');
  NEW.notes := NULLIF(btrim(COALESCE(NEW.notes, '')), '');

  IF NEW.part_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM parts p WHERE p.id = NEW.part_id AND p.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'instrument_part_org_mismatch';
  END IF;

  -- Com empréstimo aberto o instrumento não vai para manutenção nem é baixado.
  IF TG_OP = 'UPDATE'
    AND NEW.status <> 'available'
    AND OLD.status = 'available'
    AND EXISTS (
      SELECT 1 FROM instrument_loans l
      WHERE l.instrument_id = NEW.id
        AND l.status IN ('pending_acceptance', 'active')
    )
  THEN
    RAISE EXCEPTION 'instrument_has_open_loan';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER instruments_check
  BEFORE INSERT OR UPDATE ON instruments
  FOR EACH ROW EXECUTE FUNCTION instruments_check();

-- Músico com instrumento em mãos (ou aguardando aceite) não pode ser excluído.
CREATE OR REPLACE FUNCTION musicians_block_delete_with_open_loans()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Exclusão da organização inteira (cascata): deixa passar.
  IF NOT EXISTS (SELECT 1 FROM organizations o WHERE o.id = OLD.organization_id) THEN
    RETURN OLD;
  END IF;

  IF EXISTS (
    SELECT 1 FROM instrument_loans l
    WHERE l.musician_id = OLD.id
      AND l.status IN ('pending_acceptance', 'active')
  ) THEN
    RAISE EXCEPTION 'musician_has_open_instrument_loans';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER musicians_block_delete_with_open_loans
  BEFORE DELETE ON musicians
  FOR EACH ROW EXECUTE FUNCTION musicians_block_delete_with_open_loans();

-- Mesclar músicos leva os empréstimos para o destino (antes do DELETE da origem).
CREATE OR REPLACE FUNCTION merge_musicians_internal(
  p_source_id UUID,
  p_target_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  v_source musicians%ROWTYPE;
  v_target musicians%ROWTYPE;
BEGIN
  SELECT * INTO v_source FROM musicians WHERE id = p_source_id;
  SELECT * INTO v_target FROM musicians WHERE id = p_target_id;

  IF v_source.id IS NULL OR v_target.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  IF v_source.organization_id <> v_target.organization_id THEN
    RAISE EXCEPTION 'org_mismatch';
  END IF;

  IF v_source.id = v_target.id THEN
    RAISE EXCEPTION 'same_musician';
  END IF;

  IF v_source.user_id IS NOT NULL AND v_target.user_id IS NOT NULL THEN
    RAISE EXCEPTION 'both_have_accounts';
  END IF;

  INSERT INTO assignments (
    organization_id,
    musician_id,
    group_id,
    section_id,
    part_id,
    ensemble_role
  )
  SELECT
    organization_id,
    p_target_id,
    group_id,
    section_id,
    part_id,
    ensemble_role
  FROM assignments
  WHERE musician_id = p_source_id
  ON CONFLICT DO NOTHING;

  INSERT INTO event_absences (organization_id, event_id, musician_id, marked_by, marked_at)
  SELECT organization_id, event_id, p_target_id, marked_by, marked_at
  FROM event_absences
  WHERE musician_id = p_source_id
  ON CONFLICT (event_id, musician_id) DO NOTHING;

  INSERT INTO event_musicians (organization_id, event_id, musician_id)
  SELECT organization_id, event_id, p_target_id
  FROM event_musicians
  WHERE musician_id = p_source_id
  ON CONFLICT (event_id, musician_id) DO NOTHING;

  INSERT INTO piece_musicians (organization_id, piece_id, musician_id)
  SELECT organization_id, piece_id, p_target_id
  FROM piece_musicians
  WHERE musician_id = p_source_id
  ON CONFLICT (piece_id, musician_id) DO NOTHING;

  UPDATE instrument_loans
  SET musician_id = p_target_id
  WHERE musician_id = p_source_id;

  UPDATE musicians AS target
  SET
    phone = COALESCE(target.phone, v_source.phone),
    email = COALESCE(target.email, v_source.email),
    birth_date = COALESCE(target.birth_date, v_source.birth_date),
    notes = CASE
      WHEN target.notes IS NULL OR btrim(target.notes) = '' THEN v_source.notes
      ELSE target.notes
    END,
    user_id = COALESCE(target.user_id, v_source.user_id)
  WHERE target.id = p_target_id;

  DELETE FROM musicians WHERE id = p_source_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- Termo
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION default_instrument_loan_terms_title()
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$ SELECT 'Termo de empréstimo de instrumento'::TEXT $$;

CREATE OR REPLACE FUNCTION default_instrument_loan_terms_markdown()
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
SELECT $term$**{{organizacao}}** empresta a **{{musico}}** o instrumento abaixo, nas condições deste termo.

- **Instrumento:** {{instrumento}}
- **Nº de patrimônio:** {{patrimonio}}
- **Nº de série:** {{numero_serie}}
- **Estado na entrega:** {{estado}}
- **Valor estimado:** {{valor}}
- **Devolução prevista:** {{prazo}}

## Compromissos de quem recebe

- Usar o instrumento nas atividades da organização e nos estudos em casa.
- Guardar o instrumento no estojo, longe de calor, umidade e sol direto.
- Não emprestar, vender, alugar nem entregar o instrumento a outra pessoa.
- Não fazer reparos ou ajustes por conta própria. Avisar a coordenação de qualquer dano, perda ou furto em até 3 dias.
- Devolver o instrumento e os acessórios na data prevista ou quando a organização pedir, no mesmo estado em que recebeu, considerando o desgaste natural do uso.

## Responsabilidade

Em caso de dano por mau uso, perda ou furto por descuido, quem recebe se compromete a arcar com o conserto ou a reposição, até o valor estimado acima.

Data do empréstimo: {{data}}.
$term$::TEXT
$$;

GRANT EXECUTE ON FUNCTION default_instrument_loan_terms_title() TO authenticated;
GRANT EXECUTE ON FUNCTION default_instrument_loan_terms_markdown() TO authenticated;

CREATE OR REPLACE FUNCTION instrument_condition_label(p_condition instrument_condition)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_condition
    WHEN 'excellent' THEN 'Ótimo'
    WHEN 'good' THEN 'Bom'
    WHEN 'fair' THEN 'Regular'
    WHEN 'needs_repair' THEN 'Precisa de reparo'
  END;
$$;

CREATE OR REPLACE FUNCTION format_brl(p_value NUMERIC)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 'R$ ' || translate(to_char(p_value, 'FM999,999,999,990.00'), ',.', '.,');
$$;

CREATE OR REPLACE FUNCTION instrument_loan_term_hash(p_title TEXT, p_markdown TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT encode(extensions.digest(convert_to(p_title || E'\n\n' || p_markdown, 'UTF8'), 'sha256'), 'hex');
$$;

CREATE OR REPLACE FUNCTION save_instrument_loan_terms(
  p_organization_id UUID,
  p_title TEXT,
  p_markdown TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version INT;
BEGIN
  IF NOT (p_organization_id = ANY (auth_admin_org_ids())) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF p_title IS NULL OR btrim(p_title) = '' OR p_markdown IS NULL OR btrim(p_markdown) = '' THEN
    RAISE EXCEPTION 'invalid_terms';
  END IF;

  INSERT INTO instrument_loan_terms (organization_id, title, markdown, version, updated_by)
  VALUES (p_organization_id, btrim(p_title), btrim(p_markdown), 1, auth.uid())
  ON CONFLICT (organization_id) DO UPDATE
  SET
    title = EXCLUDED.title,
    markdown = EXCLUDED.markdown,
    version = instrument_loan_terms.version + 1,
    updated_by = auth.uid(),
    updated_at = now()
  WHERE instrument_loan_terms.title IS DISTINCT FROM EXCLUDED.title
    OR instrument_loan_terms.markdown IS DISTINCT FROM EXCLUDED.markdown
  RETURNING version INTO v_version;

  IF v_version IS NULL THEN
    SELECT version INTO v_version FROM instrument_loan_terms WHERE organization_id = p_organization_id;
  END IF;

  RETURN v_version;
END;
$$;

-- ---------------------------------------------------------------------------
-- RPCs de empréstimo
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION create_instrument_loan(
  p_instrument_id UUID,
  p_musician_id UUID,
  p_due_on DATE,
  p_checkout_notes TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_instrument instruments%ROWTYPE;
  v_musician musicians%ROWTYPE;
  v_org organizations%ROWTYPE;
  v_title TEXT;
  v_markdown TEXT;
  v_version INT;
  v_instrument_label TEXT;
  v_loan_id UUID;
BEGIN
  SELECT * INTO v_instrument FROM instruments WHERE id = p_instrument_id FOR UPDATE;
  IF v_instrument.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  IF NOT (v_instrument.organization_id = ANY (auth_admin_org_ids())) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT * INTO v_musician FROM musicians WHERE id = p_musician_id;
  IF v_musician.id IS NULL OR v_musician.organization_id <> v_instrument.organization_id THEN
    RAISE EXCEPTION 'musician_not_found';
  END IF;

  IF v_instrument.status <> 'available' THEN
    RAISE EXCEPTION 'instrument_unavailable';
  END IF;

  IF EXISTS (
    SELECT 1 FROM instrument_loans l
    WHERE l.instrument_id = p_instrument_id
      AND l.status IN ('pending_acceptance', 'active')
  ) THEN
    RAISE EXCEPTION 'instrument_already_on_loan';
  END IF;

  IF p_due_on IS NOT NULL AND p_due_on < current_date THEN
    RAISE EXCEPTION 'invalid_due_date';
  END IF;

  SELECT * INTO v_org FROM organizations WHERE id = v_instrument.organization_id;

  SELECT t.title, t.markdown, t.version
  INTO v_title, v_markdown, v_version
  FROM instrument_loan_terms t
  WHERE t.organization_id = v_instrument.organization_id;

  IF v_markdown IS NULL THEN
    v_title := default_instrument_loan_terms_title();
    v_markdown := default_instrument_loan_terms_markdown();
    v_version := 0;
  END IF;

  v_instrument_label := v_instrument.name || COALESCE(
    ' — ' || NULLIF(concat_ws(' ', v_instrument.brand, v_instrument.model, v_instrument.size), ''),
    ''
  );

  v_markdown := replace(v_markdown, '{{organizacao}}', v_org.name);
  v_markdown := replace(v_markdown, '{{musico}}', v_musician.full_name);
  v_markdown := replace(v_markdown, '{{instrumento}}', v_instrument_label);
  v_markdown := replace(v_markdown, '{{patrimonio}}', COALESCE(v_instrument.asset_tag, '—'));
  v_markdown := replace(v_markdown, '{{numero_serie}}', COALESCE(v_instrument.serial_number, '—'));
  v_markdown := replace(v_markdown, '{{estado}}', instrument_condition_label(v_instrument.condition));
  v_markdown := replace(
    v_markdown,
    '{{valor}}',
    COALESCE(format_brl(v_instrument.estimated_value), 'não informado')
  );
  v_markdown := replace(
    v_markdown,
    '{{prazo}}',
    COALESCE(to_char(p_due_on, 'DD/MM/YYYY'), 'quando a organização solicitar')
  );
  v_markdown := replace(v_markdown, '{{data}}', to_char(current_date, 'DD/MM/YYYY'));

  INSERT INTO instrument_loans (
    organization_id,
    instrument_id,
    musician_id,
    musician_name_snapshot,
    status,
    due_on,
    checkout_condition,
    checkout_notes,
    term_title,
    term_markdown,
    term_version,
    created_by
  )
  VALUES (
    v_instrument.organization_id,
    p_instrument_id,
    p_musician_id,
    v_musician.full_name,
    'pending_acceptance',
    p_due_on,
    v_instrument.condition,
    NULLIF(btrim(COALESCE(p_checkout_notes, '')), ''),
    v_title,
    v_markdown,
    v_version,
    auth.uid()
  )
  RETURNING id INTO v_loan_id;

  RETURN v_loan_id;
END;
$$;

-- Aceite digital: o próprio músico, logado.
CREATE OR REPLACE FUNCTION accept_instrument_loan(p_loan_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan instrument_loans%ROWTYPE;
  v_musician musicians%ROWTYPE;
  v_signer TEXT;
BEGIN
  SELECT * INTO v_loan FROM instrument_loans WHERE id = p_loan_id FOR UPDATE;
  IF v_loan.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  SELECT * INTO v_musician FROM musicians WHERE id = v_loan.musician_id;
  IF v_musician.id IS NULL OR v_musician.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF v_loan.status <> 'pending_acceptance' THEN
    RAISE EXCEPTION 'loan_not_pending';
  END IF;

  SELECT COALESCE(NULLIF(btrim(p.display_name), ''), v_musician.full_name)
  INTO v_signer
  FROM profiles p
  WHERE p.id = auth.uid();

  INSERT INTO instrument_loan_acceptances (
    organization_id, loan_id, method, accepted_by_user_id, signer_name,
    term_version, term_hash
  )
  VALUES (
    v_loan.organization_id, v_loan.id, 'digital', auth.uid(), COALESCE(v_signer, v_musician.full_name),
    v_loan.term_version, instrument_loan_term_hash(v_loan.term_title, v_loan.term_markdown)
  );

  UPDATE instrument_loans
  SET status = 'active', activated_at = now()
  WHERE id = v_loan.id;
END;
$$;

-- Aceite presencial: admin registra que o termo foi assinado em papel.
CREATE OR REPLACE FUNCTION register_in_person_instrument_loan_acceptance(
  p_loan_id UUID,
  p_signer_name TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan instrument_loans%ROWTYPE;
BEGIN
  SELECT * INTO v_loan FROM instrument_loans WHERE id = p_loan_id FOR UPDATE;
  IF v_loan.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  IF NOT (v_loan.organization_id = ANY (auth_admin_org_ids())) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF v_loan.status <> 'pending_acceptance' THEN
    RAISE EXCEPTION 'loan_not_pending';
  END IF;

  IF p_signer_name IS NULL OR btrim(p_signer_name) = '' THEN
    RAISE EXCEPTION 'invalid_signer_name';
  END IF;

  INSERT INTO instrument_loan_acceptances (
    organization_id, loan_id, method, accepted_by_user_id, signer_name, registered_by,
    term_version, term_hash
  )
  VALUES (
    v_loan.organization_id, v_loan.id, 'in_person', NULL, btrim(p_signer_name), auth.uid(),
    v_loan.term_version, instrument_loan_term_hash(v_loan.term_title, v_loan.term_markdown)
  );

  UPDATE instrument_loans
  SET status = 'active', activated_at = now()
  WHERE id = v_loan.id;
END;
$$;

CREATE OR REPLACE FUNCTION return_instrument_loan(
  p_loan_id UUID,
  p_return_condition instrument_condition,
  p_return_notes TEXT,
  p_send_to_maintenance BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan instrument_loans%ROWTYPE;
BEGIN
  SELECT * INTO v_loan FROM instrument_loans WHERE id = p_loan_id FOR UPDATE;
  IF v_loan.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  IF NOT (v_loan.organization_id = ANY (auth_admin_org_ids())) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF v_loan.status <> 'active' THEN
    RAISE EXCEPTION 'loan_not_active';
  END IF;

  IF p_return_condition IS NULL THEN
    RAISE EXCEPTION 'invalid_return_condition';
  END IF;

  UPDATE instrument_loans
  SET
    status = 'returned',
    returned_at = now(),
    returned_by = auth.uid(),
    return_condition = p_return_condition,
    return_notes = NULLIF(btrim(COALESCE(p_return_notes, '')), '')
  WHERE id = v_loan.id;

  UPDATE instruments
  SET
    condition = p_return_condition,
    status = CASE WHEN COALESCE(p_send_to_maintenance, false) THEN 'maintenance' ELSE status END
  WHERE id = v_loan.instrument_id;
END;
$$;

CREATE OR REPLACE FUNCTION cancel_instrument_loan(p_loan_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan instrument_loans%ROWTYPE;
BEGIN
  SELECT * INTO v_loan FROM instrument_loans WHERE id = p_loan_id FOR UPDATE;
  IF v_loan.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  IF NOT (v_loan.organization_id = ANY (auth_admin_org_ids())) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF v_loan.status <> 'pending_acceptance' THEN
    RAISE EXCEPTION 'loan_not_pending';
  END IF;

  UPDATE instrument_loans
  SET status = 'cancelled', cancelled_at = now()
  WHERE id = v_loan.id;
END;
$$;

CREATE OR REPLACE FUNCTION set_instrument_loan_due_on(p_loan_id UUID, p_due_on DATE)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan instrument_loans%ROWTYPE;
BEGIN
  SELECT * INTO v_loan FROM instrument_loans WHERE id = p_loan_id FOR UPDATE;
  IF v_loan.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  IF NOT (v_loan.organization_id = ANY (auth_admin_org_ids())) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF v_loan.status NOT IN ('pending_acceptance', 'active') THEN
    RAISE EXCEPTION 'loan_closed';
  END IF;

  UPDATE instrument_loans SET due_on = p_due_on WHERE id = v_loan.id;
END;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

-- Empréstimos (qualquer status) do usuário autenticado, calculados uma vez por query.
CREATE OR REPLACE FUNCTION auth_instrument_loan_instrument_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ARRAY(
    SELECT DISTINCT l.instrument_id
    FROM instrument_loans l
    INNER JOIN musicians m ON m.id = l.musician_id
    WHERE m.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION auth_musician_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ARRAY(SELECT m.id FROM musicians m WHERE m.user_id = auth.uid());
$$;

ALTER TABLE instruments ENABLE ROW LEVEL SECURITY;
ALTER TABLE instrument_loan_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE instrument_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE instrument_loan_acceptances ENABLE ROW LEVEL SECURITY;

CREATE POLICY instruments_select_visible ON instruments
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR id = ANY ((SELECT auth_instrument_loan_instrument_ids())::UUID[])
  );
CREATE POLICY instruments_insert_admin ON instruments
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY instruments_update_admin ON instruments
  FOR UPDATE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));
CREATE POLICY instruments_delete_admin ON instruments
  FOR DELETE TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

CREATE POLICY instrument_loan_terms_select_admin ON instrument_loan_terms
  FOR SELECT TO authenticated
  USING (organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[]));

CREATE POLICY instrument_loans_select_visible ON instrument_loans
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR musician_id = ANY ((SELECT auth_musician_ids())::UUID[])
  );

CREATE POLICY instrument_loan_acceptances_select_visible ON instrument_loan_acceptances
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_admin_org_ids())::UUID[])
    OR EXISTS (
      SELECT 1 FROM instrument_loans l
      WHERE l.id = instrument_loan_acceptances.loan_id
        AND l.musician_id = ANY ((SELECT auth_musician_ids())::UUID[])
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON instruments TO authenticated;
GRANT SELECT ON instrument_loan_terms TO authenticated;
GRANT SELECT ON instrument_loans TO authenticated;
GRANT SELECT ON instrument_loan_acceptances TO authenticated;

REVOKE EXECUTE ON FUNCTION instruments_check() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION musicians_block_delete_with_open_loans() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_instrument_loan_instrument_ids() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION auth_musician_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_instrument_loan_instrument_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION auth_musician_ids() TO authenticated;

REVOKE EXECUTE ON FUNCTION save_instrument_loan_terms(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION create_instrument_loan(UUID, UUID, DATE, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION accept_instrument_loan(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION register_in_person_instrument_loan_acceptance(UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION return_instrument_loan(UUID, instrument_condition, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION cancel_instrument_loan(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION set_instrument_loan_due_on(UUID, DATE) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION save_instrument_loan_terms(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION create_instrument_loan(UUID, UUID, DATE, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION accept_instrument_loan(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION register_in_person_instrument_loan_acceptance(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION return_instrument_loan(UUID, instrument_condition, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION cancel_instrument_loan(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION set_instrument_loan_due_on(UUID, DATE) TO authenticated;
