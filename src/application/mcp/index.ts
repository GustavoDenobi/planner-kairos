import type {
  McpAuthorizationRequest,
  McpConnectedClient,
  McpConnectorGateway,
  McpOrgSettings,
  McpToolUsage,
  PlatformOrgMcpSettings,
} from '@/application/ports/mcp-connector-gateway';
import { Result } from '@/domain/shared';

export type {
  McpAuthorizationRequest,
  McpConnectedClient,
  McpOrgSettings,
  McpToolUsage,
  PlatformOrgMcpSettings,
};

/** Versão do aviso de LGPD aceito pelo owner ao ligar o conector (plano-mcp-fase1.md §6.4). */
export const MCP_NOTICE_VERSION = 'mcp-aviso-v2';

export type McpConnectorDeps = {
  gateway: McpConnectorGateway;
};

async function attempt<T>(run: () => Promise<T>): Promise<Result<T, 'request_failed'>> {
  try {
    return Result.ok(await run());
  } catch {
    return Result.fail('request_failed');
  }
}

export function createMcpConnectorUseCases({ gateway }: McpConnectorDeps) {
  return {
    getAuthorizationRequest: (authorizationId: string) =>
      attempt(() => gateway.getAuthorizationRequest(authorizationId)),
    approveAuthorization: (authorizationId: string) => attempt(() => gateway.approveAuthorization(authorizationId)),
    denyAuthorization: (authorizationId: string) => attempt(() => gateway.denyAuthorization(authorizationId)),
    listAllowedOrganizationIds: () => attempt(() => gateway.listAllowedOrganizationIds()),
    listMyAdminOrganizationIds: () => attempt(() => gateway.listMyAdminOrganizationIds()),

    listConnectedClients: () => attempt(() => gateway.listConnectedClients()),
    disconnectClient: (clientId: string) => attempt(() => gateway.revokeClient(clientId)),

    /**
     * Revoga todas as concessões do usuário e marca o corte, para que tokens ainda não
     * expirados parem na próxima chamada.
     */
    disconnectAllMyClients: () =>
      attempt(async () => {
        const clients = await gateway.listConnectedClients();
        await Promise.all(clients.map((client) => gateway.revokeClient(client.clientId)));
        await gateway.markMyClientsDisconnected();
      }),

    getOrgSettings: (organizationId: string) => attempt(() => gateway.getOrgSettings(organizationId)),
    getOrgUsage: (organizationId: string) => attempt(() => gateway.getOrgUsage(organizationId)),
    enableForOrg: (organizationId: string) =>
      attempt(() => gateway.setOrgEnabled(organizationId, true, MCP_NOTICE_VERSION)),
    disableForOrg: (organizationId: string) => attempt(() => gateway.setOrgEnabled(organizationId, false, null)),
    disconnectOrganization: (organizationId: string) =>
      attempt(() => gateway.disconnectOrganization(organizationId)),
    setWriteEnabled: (organizationId: string, enabled: boolean) =>
      attempt(() => gateway.setOrgWriteEnabled(organizationId, enabled)),
    setToolEnabled: (organizationId: string, tool: string, enabled: boolean) =>
      attempt(() => gateway.setOrgToolEnabled(organizationId, tool, enabled)),

    platformGetOrgSettings: (organizationId: string) =>
      attempt(() => gateway.platformGetOrgSettings(organizationId)),
    platformSetOrgAvailable: (organizationId: string, available: boolean) =>
      attempt(() => gateway.platformSetOrgAvailable(organizationId, available)),
  };
}

export type McpConnectorUseCases = ReturnType<typeof createMcpConnectorUseCases>;
export { describeMcpRedirectDestination, type McpRedirectDestination } from './redirect-destination';
