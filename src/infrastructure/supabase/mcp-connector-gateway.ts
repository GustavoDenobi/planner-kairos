import { parseMcpToolSettings } from '@/domain/mcp/tool-catalog';
import type {
  McpConnectedClient,
  McpConnectorGateway,
  McpOrgSettings,
  McpToolUsage,
  PlatformOrgMcpSettings,
} from '@/application/ports/mcp-connector-gateway';
import { supabase } from './client';

function fail(error: { message?: string } | null, fallback: string): never {
  throw new Error(error?.message || fallback);
}

export function createMcpConnectorGateway(): McpConnectorGateway {
  return {
    async getAuthorizationRequest(authorizationId) {
      const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
      if (error || !data) {
        fail(error, 'mcp_authorization_not_found');
      }
      if ('authorization_id' in data) {
        return {
          kind: 'consent',
          authorizationId: data.authorization_id,
          clientName: data.client.name || 'Aplicativo',
          clientUri: data.client.uri || null,
          clientLogoUri: data.client.logo_uri || null,
          redirectUri: data.redirect_uri,
          scope: data.scope,
        };
      }
      return { kind: 'redirect', redirectUrl: data.redirect_url };
    },

    async approveAuthorization(authorizationId) {
      const { data, error } = await supabase.auth.oauth.approveAuthorization(authorizationId, {
        skipBrowserRedirect: true,
      });
      if (error || !data) {
        fail(error, 'mcp_authorization_failed');
      }
      return data.redirect_url;
    },

    async denyAuthorization(authorizationId) {
      const { data, error } = await supabase.auth.oauth.denyAuthorization(authorizationId, {
        skipBrowserRedirect: true,
      });
      if (error || !data) {
        fail(error, 'mcp_authorization_failed');
      }
      return data.redirect_url;
    },

    async listAllowedOrganizationIds() {
      const { data, error } = await supabase.rpc('mcp_allowed_org_ids');
      if (error) {
        fail(error, 'mcp_orgs_failed');
      }
      return ((data ?? []) as unknown[]).map((value) => String(value));
    },

    async listMyAdminOrganizationIds() {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        fail(userError, 'mcp_orgs_failed');
      }
      const { data, error } = await supabase
        .from('memberships')
        .select('organization_id')
        .eq('user_id', userData.user.id)
        .in('access_role', ['owner', 'admin']);
      if (error) {
        fail(error, 'mcp_orgs_failed');
      }
      return (data ?? []).map((row) => row.organization_id);
    },

    async listConnectedClients() {
      const [grants, usage] = await Promise.all([
        supabase.auth.oauth.listGrants(),
        supabase.rpc('get_my_mcp_client_usage'),
      ]);
      if (grants.error) {
        fail(grants.error, 'mcp_grants_failed');
      }
      const lastUsed = new Map(
        ((usage.data ?? []) as { oauth_client_id: string; last_used_at: string }[]).map((row) => [
          row.oauth_client_id,
          row.last_used_at,
        ]),
      );
      return (grants.data ?? []).map(
        (grant): McpConnectedClient => ({
          clientId: grant.client.id,
          clientName: grant.client.name || 'Aplicativo',
          clientUri: grant.client.uri || null,
          clientLogoUri: grant.client.logo_uri || null,
          grantedAt: grant.granted_at,
          lastUsedAt: lastUsed.get(grant.client.id) ?? null,
        }),
      );
    },

    async revokeClient(clientId) {
      const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
      if (error) {
        fail(error, 'mcp_revoke_failed');
      }
    },

    async markMyClientsDisconnected() {
      const { error } = await supabase.rpc('disconnect_my_mcp_clients');
      if (error) {
        fail(error, 'mcp_disconnect_failed');
      }
    },

    async getOrgSettings(organizationId) {
      const { data, error } = await supabase.rpc('get_org_mcp_settings', { p_org_id: organizationId });
      if (error) {
        fail(error, 'mcp_settings_failed');
      }
      const row = (data ?? [])[0];
      if (!row) {
        fail(null, 'org_not_found');
      }
      return {
        available: row.available,
        enabled: row.enabled,
        enabledAt: row.enabled_at,
        enabledByName: row.enabled_by_name,
        noticeVersion: row.notice_version,
        disconnectedAt: row.disconnected_at,
        requestsLast30Days: Number(row.requests_last_30_days ?? 0),
        writeEnabled: row.write_enabled === true,
        writeEnabledAt: row.write_enabled_at,
        writeEnabledByName: row.write_enabled_by_name,
        toolSettings: parseMcpToolSettings(row.tool_settings),
      } satisfies McpOrgSettings;
    },

    async getOrgUsage(organizationId) {
      const { data, error } = await supabase.rpc('get_org_mcp_usage', { p_org_id: organizationId });
      if (error) {
        fail(error, 'mcp_usage_failed');
      }
      type UsageRow = { tool: string; calls: number; failures: number; last_called_at: string | null };
      return ((data ?? []) as UsageRow[]).map(
        (row): McpToolUsage => ({
          tool: row.tool,
          calls: Number(row.calls),
          failures: Number(row.failures),
          lastCalledAt: row.last_called_at,
        }),
      );
    },

    async setOrgEnabled(organizationId, enabled, noticeVersion) {
      const { error } = await supabase.rpc('set_organization_mcp_enabled', {
        p_org_id: organizationId,
        p_enabled: enabled,
        p_notice_version: noticeVersion ?? '',
      });
      if (error) {
        fail(error, 'mcp_settings_failed');
      }
    },

    async disconnectOrganization(organizationId) {
      const { error } = await supabase.rpc('disconnect_organization_mcp_clients', { p_org_id: organizationId });
      if (error) {
        fail(error, 'mcp_disconnect_failed');
      }
    },

    async setOrgWriteEnabled(organizationId, enabled) {
      const { error } = await supabase.rpc('set_organization_mcp_write_enabled', {
        p_org_id: organizationId,
        p_enabled: enabled,
      });
      if (error) {
        fail(error, 'mcp_settings_failed');
      }
    },

    async setOrgToolEnabled(organizationId, tool, enabled) {
      const { error } = await supabase.rpc('set_organization_mcp_tool', {
        p_org_id: organizationId,
        p_tool: tool,
        p_enabled: enabled,
      });
      if (error) {
        fail(error, 'mcp_settings_failed');
      }
    },

    async platformGetOrgSettings(organizationId) {
      const { data, error } = await supabase.rpc('platform_get_organization_mcp', { p_org_id: organizationId });
      if (error) {
        fail(error, 'mcp_settings_failed');
      }
      const row = (data ?? [])[0];
      if (!row) {
        fail(null, 'org_not_found');
      }
      return {
        available: row.available,
        availableAt: row.available_at,
        availableByName: row.available_by_name,
        enabled: row.enabled,
        enabledAt: row.enabled_at,
        enabledByName: row.enabled_by_name,
        noticeVersion: row.notice_version,
        requestsLast30Days: Number(row.requests_last_30_days ?? 0),
      } satisfies PlatformOrgMcpSettings;
    },

    async platformSetOrgAvailable(organizationId, available) {
      const { error } = await supabase.rpc('platform_set_organization_mcp_available', {
        p_org_id: organizationId,
        p_available: available,
      });
      if (error) {
        fail(error, 'mcp_settings_failed');
      }
    },
  };
}
