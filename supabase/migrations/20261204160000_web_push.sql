-- Push dos avisos internos (Fase 3a: Web Push no PWA).
--
-- * Cada aparelho que aceita receber avisos grava uma linha em push_subscriptions.
-- * Quando um aviso nasce (ou recebe mais um evento fundido), um gatilho enfileira
--   uma chamada HTTP (pg_net, assíncrona) para a Edge Function send-push, que envia
--   o push. Falha de rede ou de push nunca afeta a transação que criou o aviso.
-- * Avisos fundidos não geram rajada: no máximo um push a cada 10 minutos por aviso.
-- * A URL da função e o segredo compartilhado ficam no Vault (ver DEVELOPMENT.md):
--     push_dispatch_url    → https://<ref>.supabase.co/functions/v1/send-push
--     push_dispatch_secret → mesmo valor do secret PUSH_DISPATCH_SECRET da função
--   Sem esses dois segredos, o gatilho não faz nada (push desligado).

CREATE EXTENSION IF NOT EXISTS pg_net;

-- ---------------------------------------------------------------------------
-- Assinaturas
-- ---------------------------------------------------------------------------

CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  -- android/ios entram nas fases 3b/3c (token FCM/APNs em endpoint).
  platform TEXT NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  endpoint TEXT NOT NULL UNIQUE CHECK (char_length(endpoint) BETWEEN 1 AND 2000),
  -- Chaves de criptografia do Web Push (só platform = 'web').
  p256dh TEXT CHECK (p256dh IS NULL OR char_length(p256dh) <= 200),
  auth TEXT CHECK (auth IS NULL OR char_length(auth) <= 100),
  user_agent TEXT CHECK (user_agent IS NULL OR char_length(user_agent) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_web_keys CHECK (
    platform <> 'web' OR (p256dh IS NOT NULL AND auth IS NOT NULL)
  )
);

CREATE INDEX push_subscriptions_profile_idx ON push_subscriptions (profile_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY push_subscriptions_select_own ON push_subscriptions
  FOR SELECT USING (profile_id = (SELECT auth.uid()));

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON push_subscriptions FROM anon, authenticated;
REVOKE ALL ON push_subscriptions FROM anon;

-- Grava (ou reassume) a assinatura deste aparelho para o usuário atual.
-- O mesmo navegador usado por outra pessoa passa a ser dela.
CREATE OR REPLACE FUNCTION save_push_subscription(
  p_platform TEXT,
  p_endpoint TEXT,
  p_p256dh TEXT,
  p_auth TEXT,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF p_platform = 'web' AND p_endpoint !~ '^https://' THEN
    RAISE EXCEPTION 'invalid_endpoint';
  END IF;

  INSERT INTO push_subscriptions (profile_id, platform, endpoint, p256dh, auth, user_agent)
  VALUES (v_user, p_platform, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 500))
  ON CONFLICT (endpoint) DO UPDATE SET
    profile_id = v_user,
    platform = EXCLUDED.platform,
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    user_agent = EXCLUDED.user_agent,
    last_seen_at = now();
END;
$$;

-- Esquece este aparelho (desativar ou sair da conta). Só apaga a assinatura do próprio usuário.
CREATE OR REPLACE FUNCTION delete_push_subscription(p_endpoint TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM push_subscriptions
  WHERE endpoint = p_endpoint AND profile_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION save_push_subscription(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION delete_push_subscription(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION save_push_subscription(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION delete_push_subscription(TEXT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Disparo
-- ---------------------------------------------------------------------------

ALTER TABLE notifications ADD COLUMN pushed_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION notifications_dispatch_push()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url TEXT;
  v_secret TEXT;
BEGIN
  BEGIN
    IF NEW.read_at IS NOT NULL THEN
      RETURN NULL;
    END IF;
    -- Fusões seguidas: no máximo um push a cada 10 minutos por aviso.
    IF NEW.pushed_at IS NOT NULL AND NEW.pushed_at > now() - interval '10 minutes' THEN
      RETURN NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM push_subscriptions WHERE profile_id = NEW.recipient_id) THEN
      RETURN NULL;
    END IF;

    SELECT decrypted_secret INTO v_url
    FROM vault.decrypted_secrets WHERE name = 'push_dispatch_url';
    SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets WHERE name = 'push_dispatch_secret';
    IF v_url IS NULL OR v_secret IS NULL THEN
      RETURN NULL;
    END IF;

    -- Enfileirada: só sai se a transação confirmar.
    PERFORM net.http_post(
      url := v_url,
      body := jsonb_build_object('notification_id', NEW.id),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-push-secret', v_secret
      ),
      timeout_milliseconds := 10000
    );
    -- Só pushed_at muda: não reabre este gatilho (que olha só event_count).
    UPDATE notifications SET pushed_at = now() WHERE id = NEW.id;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notifications_dispatch_push falhou: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- AFTER: com ON CONFLICT, só a operação que de fato aconteceu dispara.
-- "UPDATE OF event_count" ignora a marcação de leitura e o próprio pushed_at.
CREATE TRIGGER notifications_dispatch_push
  AFTER INSERT OR UPDATE OF event_count ON notifications
  FOR EACH ROW EXECUTE FUNCTION notifications_dispatch_push();
