-- Conector MCP (fase 1): liberação pelo admin do sistema, chave do owner, desconexão e registro de uso.
-- Plano: plano-mcp-fase1.md.
--
-- O servidor MCP (api/mcp) chama o PostgREST com o access token OAuth do próprio usuário.
-- Toda chamada de ferramenta passa antes por mcp_authorize(), que confere sessão, papel,
-- liberação e limite de uso. Nada aqui é gravável direto pelo tenant: as colunas novas de
-- organizations ficam fora do GRANT UPDATE (20261211120000_protect_organization_columns.sql).

-- ---------------------------------------------------------------------------
-- Colunas
-- ---------------------------------------------------------------------------

ALTER TABLE organizations
  ADD COLUMN mcp_available BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN mcp_available_at TIMESTAMPTZ,
  ADD COLUMN mcp_available_by UUID REFERENCES profiles (id) ON DELETE SET NULL,
  ADD COLUMN mcp_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN mcp_enabled_at TIMESTAMPTZ,
  ADD COLUMN mcp_enabled_by UUID REFERENCES profiles (id) ON DELETE SET NULL,
  ADD COLUMN mcp_notice_version TEXT,
  ADD COLUMN mcp_disconnected_at TIMESTAMPTZ;

ALTER TABLE profiles
  ADD COLUMN mcp_disconnected_at TIMESTAMPTZ;

-- profiles tem policy de UPDATE do próprio usuário e privilégio de UPDATE na tabela inteira
-- (revogar só a coluna não teria efeito). O marco só muda pela RPC, que roda como dono.
CREATE OR REPLACE FUNCTION profiles_guard_mcp_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.mcp_disconnected_at IS DISTINCT FROM OLD.mcp_disconnected_at
     AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_guard_mcp_columns
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION profiles_guard_mcp_columns();

-- ---------------------------------------------------------------------------
-- Registro de uso (sem argumentos nem resultados)
-- ---------------------------------------------------------------------------

CREATE TABLE mcp_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles (id) ON DELETE SET NULL,
  oauth_client_id UUID,
  tool TEXT NOT NULL CHECK (char_length(tool) BETWEEN 1 AND 80),
  ok BOOLEAN NOT NULL,
  error_code TEXT CHECK (error_code IS NULL OR char_length(error_code) <= 80),
  duration_ms INT CHECK (duration_ms IS NULL OR duration_ms >= 0),
  result_count INT CHECK (result_count IS NULL OR result_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX mcp_requests_org_created_idx ON mcp_requests (organization_id, created_at DESC);
CREATE INDEX mcp_requests_user_client_idx ON mcp_requests (user_id, oauth_client_id, created_at DESC);

ALTER TABLE mcp_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY mcp_requests_select_admin ON mcp_requests
  FOR SELECT TO authenticated
  USING (
    has_org_role(organization_id, ARRAY['owner', 'admin']::access_role[])
    OR is_platform_admin()
  );

-- Sem policy de INSERT/UPDATE/DELETE: só via RPC.

-- ---------------------------------------------------------------------------
-- Acesso
-- ---------------------------------------------------------------------------

-- Orgs em que o usuário pode usar o conector agora. Usa memberships direto: o admin
-- da plataforma NÃO ganha acesso às orgs por este caminho.
CREATE OR REPLACE FUNCTION mcp_allowed_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.organization_id
  FROM memberships m
  JOIN organizations o ON o.id = m.organization_id
  WHERE m.user_id = auth.uid()
    AND m.access_role IN ('owner', 'admin')
    AND o.mcp_available
    AND o.mcp_enabled;
$$;

-- Sessão OAuth do token atual, se ainda valer (não revogada e posterior aos "desconectar").
-- Retorna o oauth_client_id da sessão, ou NULL se inválida.
CREATE OR REPLACE FUNCTION mcp_current_client_id(p_org_id UUID)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_id UUID;
  v_client_id UUID;
  v_session_created TIMESTAMPTZ;
  v_user_cutoff TIMESTAMPTZ;
  v_org_cutoff TIMESTAMPTZ;
BEGIN
  BEGIN
    v_session_id := NULLIF(auth.jwt() ->> 'session_id', '')::UUID;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
  END;

  IF v_session_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Revogar a concessão apaga as sessões daquele cliente: sessão ausente = desconectado.
  SELECT s.oauth_client_id, s.created_at
  INTO v_client_id, v_session_created
  FROM auth.sessions s
  WHERE s.id = v_session_id
    AND s.user_id = auth.uid();

  -- Só tokens emitidos para um cliente OAuth (Claude, ChatGPT...). Sessão do app não serve.
  IF v_client_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT p.mcp_disconnected_at INTO v_user_cutoff FROM profiles p WHERE p.id = auth.uid();
  SELECT o.mcp_disconnected_at INTO v_org_cutoff FROM organizations o WHERE o.id = p_org_id;

  IF v_user_cutoff IS NOT NULL AND v_session_created <= v_user_cutoff THEN
    RETURN NULL;
  END IF;

  IF v_org_cutoff IS NOT NULL AND v_session_created <= v_org_cutoff THEN
    RETURN NULL;
  END IF;

  RETURN v_client_id;
END;
$$;

-- Orgs disponíveis para o token atual (ferramenta listar_organizacoes).
CREATE OR REPLACE FUNCTION mcp_list_organizations()
RETURNS TABLE (id UUID, slug TEXT, name TEXT, time_zone TEXT, access_role access_role)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.id, o.slug, o.name, o.time_zone, m.access_role
  FROM organizations o
  JOIN memberships m ON m.organization_id = o.id AND m.user_id = auth.uid()
  WHERE o.id IN (SELECT mcp_allowed_org_ids())
    AND mcp_current_client_id(o.id) IS NOT NULL
  ORDER BY o.name;
$$;

-- Porta de entrada de toda ferramenta que lê uma organização.
-- Erros: not_authenticated, mcp_session_invalid, mcp_org_not_allowed.
CREATE OR REPLACE FUNCTION mcp_authorize(p_org_slug TEXT)
RETURNS TABLE (id UUID, slug TEXT, name TEXT, time_zone TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org organizations%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_org FROM organizations o WHERE o.slug = btrim(lower(p_org_slug));

  IF v_org.id IS NULL OR v_org.id NOT IN (SELECT mcp_allowed_org_ids()) THEN
    RAISE EXCEPTION 'mcp_org_not_allowed';
  END IF;

  IF mcp_current_client_id(v_org.id) IS NULL THEN
    RAISE EXCEPTION 'mcp_session_invalid';
  END IF;

  RETURN QUERY SELECT v_org.id, v_org.slug, v_org.name, v_org.time_zone;
END;
$$;

-- Conferida em toda requisição HTTP ao servidor MCP: sessão OAuth viva e limite de uso.
-- Erros: not_authenticated, mcp_session_invalid, rate_limited.
CREATE OR REPLACE FUNCTION mcp_authorize_session()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  PERFORM assert_rate_limit('mcp_request', auth.uid()::TEXT, 120, 60);

  BEGIN
    v_session_id := NULLIF(auth.jwt() ->> 'session_id', '')::UUID;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'mcp_session_invalid';
  END;

  IF NOT EXISTS (
    SELECT 1 FROM auth.sessions s
    WHERE s.id = v_session_id AND s.user_id = auth.uid() AND s.oauth_client_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'mcp_session_invalid';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION log_mcp_request(
  p_org_id UUID,
  p_tool TEXT,
  p_ok BOOLEAN,
  p_error_code TEXT,
  p_duration_ms INT,
  p_result_count INT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client_id UUID;
BEGIN
  IF auth.uid() IS NULL OR p_org_id IS NULL THEN
    RETURN;
  END IF;

  IF p_org_id NOT IN (SELECT mcp_allowed_org_ids()) THEN
    RETURN;
  END IF;

  v_client_id := mcp_current_client_id(p_org_id);
  IF v_client_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO mcp_requests (
    organization_id, user_id, oauth_client_id, tool, ok, error_code, duration_ms, result_count
  ) VALUES (
    p_org_id, auth.uid(), v_client_id, left(p_tool, 80), p_ok, left(NULLIF(p_error_code, ''), 80),
    CASE WHEN p_duration_ms IS NULL THEN NULL ELSE GREATEST(p_duration_ms, 0) END,
    CASE WHEN p_result_count IS NULL THEN NULL ELSE GREATEST(p_result_count, 0) END
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- Configuração da organização (owner/admin)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION get_org_mcp_settings(p_org_id UUID)
RETURNS TABLE (
  available BOOLEAN,
  enabled BOOLEAN,
  enabled_at TIMESTAMPTZ,
  enabled_by_name TEXT,
  notice_version TEXT,
  disconnected_at TIMESTAMPTZ,
  requests_last_30_days BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT has_org_role(p_org_id, ARRAY['owner', 'admin']::access_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  SELECT
    o.mcp_available,
    o.mcp_enabled,
    o.mcp_enabled_at,
    p.display_name,
    o.mcp_notice_version,
    o.mcp_disconnected_at,
    (SELECT count(*) FROM mcp_requests r
      WHERE r.organization_id = o.id AND r.created_at > now() - interval '30 days')
  FROM organizations o
  LEFT JOIN profiles p ON p.id = o.mcp_enabled_by
  WHERE o.id = p_org_id;
END;
$$;

-- Uso dos últimos 30 dias por ferramenta.
CREATE OR REPLACE FUNCTION get_org_mcp_usage(p_org_id UUID)
RETURNS TABLE (tool TEXT, calls BIGINT, failures BIGINT, last_called_at TIMESTAMPTZ)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT has_org_role(p_org_id, ARRAY['owner', 'admin']::access_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  SELECT r.tool, count(*), count(*) FILTER (WHERE NOT r.ok), max(r.created_at)
  FROM mcp_requests r
  WHERE r.organization_id = p_org_id
    AND r.created_at > now() - interval '30 days'
  GROUP BY r.tool
  ORDER BY count(*) DESC, r.tool;
END;
$$;

-- Último uso de cada cliente OAuth pelo próprio usuário (lista "IAs conectadas").
CREATE OR REPLACE FUNCTION get_my_mcp_client_usage()
RETURNS TABLE (oauth_client_id UUID, last_used_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.oauth_client_id, max(r.created_at)
  FROM mcp_requests r
  WHERE r.user_id = auth.uid()
    AND r.oauth_client_id IS NOT NULL
  GROUP BY r.oauth_client_id;
$$;

CREATE OR REPLACE FUNCTION set_organization_mcp_enabled(
  p_org_id UUID,
  p_enabled BOOLEAN,
  p_notice_version TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_available BOOLEAN;
BEGIN
  IF NOT has_org_role(p_org_id, ARRAY['owner']::access_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT mcp_available INTO v_available FROM organizations WHERE id = p_org_id;

  IF p_enabled AND NOT COALESCE(v_available, false) THEN
    RAISE EXCEPTION 'mcp_not_available';
  END IF;

  IF p_enabled AND btrim(COALESCE(p_notice_version, '')) = '' THEN
    RAISE EXCEPTION 'mcp_notice_required';
  END IF;

  UPDATE organizations
  SET
    mcp_enabled = p_enabled,
    mcp_enabled_at = CASE WHEN p_enabled THEN now() ELSE mcp_enabled_at END,
    mcp_enabled_by = CASE WHEN p_enabled THEN auth.uid() ELSE mcp_enabled_by END,
    mcp_notice_version = CASE WHEN p_enabled THEN btrim(p_notice_version) ELSE mcp_notice_version END
  WHERE id = p_org_id;
END;
$$;

CREATE OR REPLACE FUNCTION disconnect_my_mcp_clients()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  UPDATE profiles SET mcp_disconnected_at = now() WHERE id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION disconnect_organization_mcp_clients(p_org_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT has_org_role(p_org_id, ARRAY['owner']::access_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  UPDATE organizations SET mcp_disconnected_at = now() WHERE id = p_org_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- Admin do sistema
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION platform_get_organization_mcp(p_org_id UUID)
RETURNS TABLE (
  available BOOLEAN,
  available_at TIMESTAMPTZ,
  available_by_name TEXT,
  enabled BOOLEAN,
  enabled_at TIMESTAMPTZ,
  enabled_by_name TEXT,
  notice_version TEXT,
  requests_last_30_days BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM platform_require_admin();

  RETURN QUERY
  SELECT
    o.mcp_available,
    o.mcp_available_at,
    pa.display_name,
    o.mcp_enabled,
    o.mcp_enabled_at,
    pe.display_name,
    o.mcp_notice_version,
    (SELECT count(*) FROM mcp_requests r
      WHERE r.organization_id = o.id AND r.created_at > now() - interval '30 days')
  FROM organizations o
  LEFT JOIN profiles pa ON pa.id = o.mcp_available_by
  LEFT JOIN profiles pe ON pe.id = o.mcp_enabled_by
  WHERE o.id = p_org_id;
END;
$$;

CREATE OR REPLACE FUNCTION platform_set_organization_mcp_available(
  p_org_id UUID,
  p_available BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM platform_require_admin();

  IF NOT EXISTS (SELECT 1 FROM organizations WHERE id = p_org_id) THEN
    RAISE EXCEPTION 'org_not_found';
  END IF;

  UPDATE organizations
  SET
    mcp_available = p_available,
    mcp_available_at = now(),
    mcp_available_by = auth.uid()
  WHERE id = p_org_id;

  PERFORM log_platform_audit(
    'organization.mcp_available',
    'organization',
    p_org_id,
    jsonb_build_object('available', p_available)
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------

REVOKE ALL ON FUNCTION mcp_allowed_org_ids() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION mcp_current_client_id(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mcp_list_organizations() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION mcp_authorize(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION mcp_authorize_session() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION log_mcp_request(UUID, TEXT, BOOLEAN, TEXT, INT, INT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_org_mcp_settings(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_org_mcp_usage(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_my_mcp_client_usage() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION set_organization_mcp_enabled(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION disconnect_my_mcp_clients() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION disconnect_organization_mcp_clients(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION platform_get_organization_mcp(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION platform_set_organization_mcp_available(UUID, BOOLEAN) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION mcp_allowed_org_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION mcp_list_organizations() TO authenticated;
GRANT EXECUTE ON FUNCTION mcp_authorize(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION mcp_authorize_session() TO authenticated;
GRANT EXECUTE ON FUNCTION log_mcp_request(UUID, TEXT, BOOLEAN, TEXT, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_org_mcp_settings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_org_mcp_usage(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_my_mcp_client_usage() TO authenticated;
GRANT EXECUTE ON FUNCTION set_organization_mcp_enabled(UUID, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION disconnect_my_mcp_clients() TO authenticated;
GRANT EXECUTE ON FUNCTION disconnect_organization_mcp_clients(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION platform_get_organization_mcp(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION platform_set_organization_mcp_available(UUID, BOOLEAN) TO authenticated;
