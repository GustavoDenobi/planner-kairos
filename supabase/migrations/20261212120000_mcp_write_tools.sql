-- Conector MCP: permissão de escrita e liga/desliga por ferramenta.
--
-- mcp_write_enabled é a permissão separada ("a IA pode alterar dados"); sem ela nenhuma
-- ferramenta de escrita roda, mesmo que esteja ligada na lista. mcp_tool_settings guarda só
-- o que o owner mudou: { "nome_da_ferramenta": true|false }. O padrão de cada ferramenta
-- (consulta ligada, escrita desligada) fica no catálogo do código (src/domain/mcp/tool-catalog.ts).
-- Colunas novas de organizations já nascem sem UPDATE para o tenant
-- (20261211120000_protect_organization_columns.sql): só mudam pelas RPCs abaixo.

ALTER TABLE organizations
  ADD COLUMN mcp_write_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN mcp_write_enabled_at TIMESTAMPTZ,
  ADD COLUMN mcp_write_enabled_by UUID REFERENCES profiles (id) ON DELETE SET NULL,
  ADD COLUMN mcp_tool_settings JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(mcp_tool_settings) = 'object');

-- ---------------------------------------------------------------------------
-- Porta de entrada das ferramentas: agora devolve também quem chama e as permissões.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS mcp_authorize(TEXT);

CREATE FUNCTION mcp_authorize(p_org_slug TEXT)
RETURNS TABLE (
  id UUID,
  slug TEXT,
  name TEXT,
  time_zone TEXT,
  user_id UUID,
  write_enabled BOOLEAN,
  tool_settings JSONB
)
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

  RETURN QUERY SELECT
    v_org.id, v_org.slug, v_org.name, v_org.time_zone, auth.uid(),
    v_org.mcp_write_enabled, v_org.mcp_tool_settings;
END;
$$;

-- ---------------------------------------------------------------------------
-- Configuração da organização
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS get_org_mcp_settings(UUID);

CREATE FUNCTION get_org_mcp_settings(p_org_id UUID)
RETURNS TABLE (
  available BOOLEAN,
  enabled BOOLEAN,
  enabled_at TIMESTAMPTZ,
  enabled_by_name TEXT,
  notice_version TEXT,
  disconnected_at TIMESTAMPTZ,
  requests_last_30_days BIGINT,
  write_enabled BOOLEAN,
  write_enabled_at TIMESTAMPTZ,
  write_enabled_by_name TEXT,
  tool_settings JSONB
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
      WHERE r.organization_id = o.id AND r.created_at > now() - interval '30 days'),
    o.mcp_write_enabled,
    o.mcp_write_enabled_at,
    pw.display_name,
    o.mcp_tool_settings
  FROM organizations o
  LEFT JOIN profiles p ON p.id = o.mcp_enabled_by
  LEFT JOIN profiles pw ON pw.id = o.mcp_write_enabled_by
  WHERE o.id = p_org_id;
END;
$$;

CREATE OR REPLACE FUNCTION set_organization_mcp_write_enabled(p_org_id UUID, p_enabled BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT has_org_role(p_org_id, ARRAY['owner']::access_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  UPDATE organizations
  SET
    mcp_write_enabled = p_enabled,
    mcp_write_enabled_at = CASE WHEN p_enabled THEN now() ELSE mcp_write_enabled_at END,
    mcp_write_enabled_by = CASE WHEN p_enabled THEN auth.uid() ELSE mcp_write_enabled_by END
  WHERE id = p_org_id;
END;
$$;

CREATE OR REPLACE FUNCTION set_organization_mcp_tool(p_org_id UUID, p_tool TEXT, p_enabled BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT has_org_role(p_org_id, ARRAY['owner']::access_role[]) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF p_tool IS NULL OR p_tool !~ '^[a-z][a-z_]{1,79}$' THEN
    RAISE EXCEPTION 'invalid_tool';
  END IF;

  UPDATE organizations
  SET mcp_tool_settings = mcp_tool_settings || jsonb_build_object(p_tool, p_enabled)
  WHERE id = p_org_id;
END;
$$;

REVOKE ALL ON FUNCTION mcp_authorize(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_org_mcp_settings(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION set_organization_mcp_write_enabled(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION set_organization_mcp_tool(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION mcp_authorize(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_org_mcp_settings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION set_organization_mcp_write_enabled(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION set_organization_mcp_tool(UUID, TEXT, BOOLEAN) TO authenticated;
