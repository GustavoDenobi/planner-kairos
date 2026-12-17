-- Owner/admin só podem alterar pelo PostgREST as colunas que a tela de Configuração edita.
--
-- Antes, a policy organizations_update_admin liberava UPDATE de qualquer coluna, então um
-- owner/admin podia trocar o próprio plan_id (ou o slug) com um PATCH direto na API.
-- O RLS escolhe as linhas; quem escolhe as colunas é o privilégio de coluna.
--
-- As RPCs SECURITY DEFINER (platform_assign_organization_plan, cobrança manual etc.) rodam
-- como dono da tabela e não são afetadas. Triggers que mexem em NEW (updated_at) também não.
-- Coluna nova em organizations nasce sem UPDATE para o tenant: para liberar, inclua aqui.

REVOKE UPDATE ON organizations FROM anon, authenticated;

GRANT UPDATE (
  name,
  image_storage_key,
  time_zone,
  rules_title,
  rules_markdown,
  rules_version,
  requires_rules_acceptance
) ON organizations TO authenticated;
