-- AI usage quotas: monthly analyses per organization (set on the plan), an audit
-- log of every analysis, and a per-file result cache so repeating an analysis of
-- the same file content does not spend another credit.

ALTER TABLE plans
  -- Existing plans start protected; the platform admin tunes each plan afterwards.
  ADD COLUMN max_ai_requests_per_month INT DEFAULT 100
  CHECK (max_ai_requests_per_month IS NULL OR max_ai_requests_per_month >= 0);

COMMENT ON COLUMN plans.max_ai_requests_per_month IS
  'AI analyses per calendar month (America/Sao_Paulo). NULL = unlimited, 0 = AI disabled.';

CREATE TABLE ai_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  feature TEXT NOT NULL
    CHECK (feature IN (
      'suggest_toc', 'suggest_part_split', 'suggest_piece_details', 'suggest_file_part'
    )),
  piece_file_id UUID REFERENCES piece_files (id) ON DELETE SET NULL,
  content_hash TEXT,
  -- Extra cache key for results that depend on organization data (parts, categories...).
  input_key TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'succeeded', 'failed')),
  charged BOOLEAN NOT NULL DEFAULT true,
  model TEXT,
  input_tokens INT,
  output_tokens INT,
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX ai_requests_org_created_idx ON ai_requests (organization_id, created_at DESC);
CREATE INDEX ai_requests_created_idx ON ai_requests (created_at) WHERE charged;
CREATE INDEX ai_requests_cache_idx
  ON ai_requests (organization_id, feature, content_hash, input_key, created_at DESC)
  WHERE status = 'succeeded';

-- Only edge functions (service role) read or write the log.
ALTER TABLE ai_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ai_requests FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON ai_requests TO service_role;

/** Start of the current quota month, in the timezone the product uses. */
CREATE OR REPLACE FUNCTION ai_quota_month_start()
RETURNS TIMESTAMPTZ
LANGUAGE sql
STABLE
AS $$
  SELECT date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo';
$$;

/** Credits spent this month: finished charged requests plus recent in-flight ones. */
CREATE OR REPLACE FUNCTION ai_requests_used_this_month(p_org_id UUID)
RETURNS INT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::INT
  FROM ai_requests
  WHERE organization_id = p_org_id
    AND charged
    AND created_at >= ai_quota_month_start()
    AND (status = 'succeeded' OR (status = 'pending' AND created_at > now() - INTERVAL '15 minutes'));
$$;

/**
 * Reserves one credit before calling the AI. Raises:
 *   ai_disabled_for_plan, ai_quota_exceeded, ai_global_limit.
 * Concurrent reservations of the same organization are serialized by a row lock.
 */
CREATE OR REPLACE FUNCTION reserve_ai_request(
  p_org_id UUID,
  p_user_id UUID,
  p_feature TEXT,
  p_piece_file_id UUID,
  p_content_hash TEXT,
  p_input_key TEXT,
  p_global_daily_limit INT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit INT;
  v_id UUID;
BEGIN
  SELECT p.max_ai_requests_per_month
  INTO v_limit
  FROM organizations o
  JOIN plans p ON p.id = o.plan_id
  WHERE o.id = p_org_id
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'organization_not_found';
  END IF;

  IF v_limit = 0 THEN
    RAISE EXCEPTION 'ai_disabled_for_plan';
  END IF;

  IF v_limit IS NOT NULL AND ai_requests_used_this_month(p_org_id) >= v_limit THEN
    RAISE EXCEPTION 'ai_quota_exceeded';
  END IF;

  IF p_global_daily_limit IS NOT NULL AND (
    SELECT COUNT(*)
    FROM ai_requests
    WHERE charged
      AND status <> 'failed'
      AND created_at > now() - INTERVAL '24 hours'
  ) >= p_global_daily_limit THEN
    RAISE EXCEPTION 'ai_global_limit';
  END IF;

  INSERT INTO ai_requests (
    organization_id, user_id, feature, piece_file_id, content_hash, input_key
  )
  VALUES (
    p_org_id, p_user_id, p_feature, p_piece_file_id, p_content_hash, COALESCE(p_input_key, '')
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

/** Closes a reservation. A failed analysis gives the credit back. */
CREATE OR REPLACE FUNCTION finish_ai_request(
  p_request_id UUID,
  p_succeeded BOOLEAN,
  p_model TEXT,
  p_input_tokens INT,
  p_output_tokens INT,
  p_result JSONB
)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE ai_requests
  SET
    status = CASE WHEN p_succeeded THEN 'succeeded' ELSE 'failed' END,
    charged = p_succeeded,
    model = p_model,
    input_tokens = p_input_tokens,
    output_tokens = p_output_tokens,
    result = CASE WHEN p_succeeded THEN p_result ELSE NULL END,
    finished_at = now()
  WHERE id = p_request_id;
$$;

REVOKE ALL ON FUNCTION ai_requests_used_this_month(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION reserve_ai_request(UUID, UUID, TEXT, UUID, TEXT, TEXT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION finish_ai_request(UUID, BOOLEAN, TEXT, INT, INT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ai_requests_used_this_month(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION reserve_ai_request(UUID, UUID, TEXT, UUID, TEXT, TEXT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION finish_ai_request(UUID, BOOLEAN, TEXT, INT, INT, JSONB) TO service_role;

/** Quota of the current month, for members of the organization. */
CREATE OR REPLACE FUNCTION get_org_ai_usage(p_org_id UUID)
RETURNS TABLE (
  used_this_month INT,
  max_per_month INT,
  resets_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF NOT is_org_member(p_org_id) AND NOT is_platform_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  SELECT
    ai_requests_used_this_month(p_org_id),
    p.max_ai_requests_per_month,
    (ai_quota_month_start() AT TIME ZONE 'America/Sao_Paulo' + INTERVAL '1 month')
      AT TIME ZONE 'America/Sao_Paulo'
  FROM organizations o
  JOIN plans p ON p.id = o.plan_id
  WHERE o.id = p_org_id;
END;
$$;

GRANT EXECUTE ON FUNCTION get_org_ai_usage(UUID) TO authenticated;

-- Platform plan RPCs gain the AI quota (return types change, so drop first).
DROP FUNCTION IF EXISTS platform_list_plans();
DROP FUNCTION IF EXISTS platform_get_plan(UUID);
DROP FUNCTION IF EXISTS platform_upsert_plan(UUID, TEXT, TEXT, TEXT, INT, INT, INT, BIGINT, BOOLEAN, INT);

CREATE FUNCTION platform_list_plans()
RETURNS TABLE (
  id UUID,
  name TEXT,
  slug TEXT,
  description TEXT,
  max_groups INT,
  max_musicians INT,
  max_pieces INT,
  max_storage_bytes BIGINT,
  max_ai_requests_per_month INT,
  is_active BOOLEAN,
  sort_order INT,
  organizations_count INT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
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
    p.id,
    p.name,
    p.slug,
    p.description,
    p.max_groups,
    p.max_musicians,
    p.max_pieces,
    p.max_storage_bytes,
    p.max_ai_requests_per_month,
    p.is_active,
    p.sort_order,
    (SELECT COUNT(*)::INT FROM organizations o WHERE o.plan_id = p.id),
    p.created_at,
    p.updated_at
  FROM plans p
  ORDER BY p.sort_order, p.name;
END;
$$;

CREATE FUNCTION platform_get_plan(p_plan_id UUID)
RETURNS TABLE (
  id UUID,
  name TEXT,
  slug TEXT,
  description TEXT,
  max_groups INT,
  max_musicians INT,
  max_pieces INT,
  max_storage_bytes BIGINT,
  max_ai_requests_per_month INT,
  is_active BOOLEAN,
  sort_order INT,
  organizations_count INT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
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
    p.id,
    p.name,
    p.slug,
    p.description,
    p.max_groups,
    p.max_musicians,
    p.max_pieces,
    p.max_storage_bytes,
    p.max_ai_requests_per_month,
    p.is_active,
    p.sort_order,
    (SELECT COUNT(*)::INT FROM organizations o WHERE o.plan_id = p.id),
    p.created_at,
    p.updated_at
  FROM plans p
  WHERE p.id = p_plan_id;
END;
$$;

CREATE FUNCTION platform_upsert_plan(
  p_plan_id UUID,
  p_name TEXT,
  p_slug TEXT,
  p_description TEXT,
  p_max_groups INT,
  p_max_musicians INT,
  p_max_pieces INT,
  p_max_storage_bytes BIGINT,
  p_max_ai_requests_per_month INT,
  p_is_active BOOLEAN,
  p_sort_order INT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_id UUID;
  v_name TEXT;
  v_slug TEXT;
BEGIN
  PERFORM platform_require_admin();

  v_name := btrim(COALESCE(p_name, ''));
  v_slug := lower(btrim(COALESCE(p_slug, '')));

  IF v_name = '' OR v_slug = '' THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;

  IF p_max_ai_requests_per_month IS NOT NULL AND p_max_ai_requests_per_month < 0 THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;

  IF p_plan_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM plans WHERE slug = v_slug) THEN
      RAISE EXCEPTION 'slug_taken';
    END IF;

    INSERT INTO plans (
      name,
      slug,
      description,
      max_groups,
      max_musicians,
      max_pieces,
      max_storage_bytes,
      max_ai_requests_per_month,
      is_active,
      sort_order
    )
    VALUES (
      v_name,
      v_slug,
      NULLIF(btrim(COALESCE(p_description, '')), ''),
      p_max_groups,
      p_max_musicians,
      p_max_pieces,
      p_max_storage_bytes,
      p_max_ai_requests_per_month,
      COALESCE(p_is_active, true),
      COALESCE(p_sort_order, 0)
    )
    RETURNING id INTO v_plan_id;

    PERFORM log_platform_audit('create_plan', 'plan', v_plan_id, jsonb_build_object('slug', v_slug));
  ELSE
    IF EXISTS (
      SELECT 1 FROM plans
      WHERE slug = v_slug AND id <> p_plan_id
    ) THEN
      RAISE EXCEPTION 'slug_taken';
    END IF;

    UPDATE plans
    SET
      name = v_name,
      slug = v_slug,
      description = NULLIF(btrim(COALESCE(p_description, '')), ''),
      max_groups = p_max_groups,
      max_musicians = p_max_musicians,
      max_pieces = p_max_pieces,
      max_storage_bytes = p_max_storage_bytes,
      max_ai_requests_per_month = p_max_ai_requests_per_month,
      is_active = COALESCE(p_is_active, is_active),
      sort_order = COALESCE(p_sort_order, sort_order)
    WHERE id = p_plan_id
    RETURNING id INTO v_plan_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'plan_not_found';
    END IF;

    PERFORM log_platform_audit('update_plan', 'plan', v_plan_id, jsonb_build_object('slug', v_slug));
  END IF;

  RETURN v_plan_id;
END;
$$;

GRANT EXECUTE ON FUNCTION platform_list_plans() TO authenticated;
GRANT EXECUTE ON FUNCTION platform_get_plan(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION platform_upsert_plan(UUID, TEXT, TEXT, TEXT, INT, INT, INT, BIGINT, INT, BOOLEAN, INT) TO authenticated;
