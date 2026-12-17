import type { SupabaseClient } from '@supabase/supabase-js';
import {
  McpAccessError,
  type McpAccessErrorCode,
  type McpAccessGateway,
  type McpOrganizationSummary,
} from '@/mcp/types';
import { parseMcpToolSettings } from '@/domain/mcp/tool-catalog';

const ACCESS_CODES: McpAccessErrorCode[] = [
  'mcp_org_not_allowed',
  'mcp_session_invalid',
  'rate_limited',
  'not_authenticated',
];

/** Converte o erro do PostgREST (RAISE EXCEPTION 'codigo') em McpAccessError quando for de acesso. */
export function toAccessError(error: { message?: string } | null): McpAccessError | null {
  const message = error?.message ?? '';
  const code = ACCESS_CODES.find((candidate) => message.includes(candidate));
  return code ? new McpAccessError(code) : null;
}

export function createMcpAccessGateway(client: SupabaseClient): McpAccessGateway {
  return {
    async authorize(orgSlug) {
      const { data, error } = await client.rpc('mcp_authorize', { p_org_slug: orgSlug });
      if (error) {
        throw toAccessError(error) ?? new Error(error.message);
      }
      type AuthorizeRow = {
        id: string;
        slug: string;
        name: string;
        time_zone: string;
        user_id: string;
        write_enabled: boolean | null;
        tool_settings: unknown;
      };
      const row = (data as AuthorizeRow[] | null)?.[0];
      if (!row) {
        throw new McpAccessError('mcp_org_not_allowed');
      }
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        timeZone: row.time_zone,
        userId: row.user_id,
        writeEnabled: row.write_enabled === true,
        toolSettings: parseMcpToolSettings(row.tool_settings),
      };
    },

    async listOrganizations() {
      const { data, error } = await client.rpc('mcp_list_organizations');
      if (error) {
        throw toAccessError(error) ?? new Error(error.message);
      }
      return ((data ?? []) as { id: string; slug: string; name: string; time_zone: string; access_role: string }[])
        .filter((row) => row.access_role === 'owner' || row.access_role === 'admin')
        .map(
          (row): McpOrganizationSummary => ({
            id: row.id,
            slug: row.slug,
            name: row.name,
            timeZone: row.time_zone,
            accessRole: row.access_role as 'owner' | 'admin',
          }),
        );
    },

    async log(entry) {
      if (!entry.organizationId) {
        return;
      }
      const { error } = await client.rpc('log_mcp_request', {
        p_org_id: entry.organizationId,
        p_tool: entry.tool,
        p_ok: entry.ok,
        p_error_code: entry.errorCode,
        p_duration_ms: Math.max(0, Math.round(entry.durationMs)),
        p_result_count: entry.resultCount,
      });
      if (error) {
        console.warn('[mcp] log failed', error.message);
      }
    },
  };
}

/** Sessão OAuth viva e limite de uso; chamado em toda requisição HTTP. */
export async function authorizeMcpSession(client: SupabaseClient): Promise<void> {
  const { error } = await client.rpc('mcp_authorize_session');
  if (error) {
    throw toAccessError(error) ?? new Error(error.message);
  }
}
