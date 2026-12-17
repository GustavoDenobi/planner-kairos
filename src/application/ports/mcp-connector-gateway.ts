/** Conector MCP (IA externa): consentimento OAuth, concessões e configuração da organização. */

export type McpAuthorizationRequest =
  | {
      kind: 'consent';
      authorizationId: string;
      clientName: string;
      clientUri: string | null;
      clientLogoUri: string | null;
      redirectUri: string;
      scope: string;
    }
  /** Já consentido antes: basta seguir para o cliente. */
  | { kind: 'redirect'; redirectUrl: string };

export type McpConnectedClient = {
  clientId: string;
  clientName: string;
  clientUri: string | null;
  clientLogoUri: string | null;
  grantedAt: string;
  lastUsedAt: string | null;
};

export type McpOrgSettings = {
  available: boolean;
  enabled: boolean;
  enabledAt: string | null;
  enabledByName: string | null;
  noticeVersion: string | null;
  disconnectedAt: string | null;
  requestsLast30Days: number;
  /** Permissão separada para a IA alterar dados. */
  writeEnabled: boolean;
  writeEnabledAt: string | null;
  writeEnabledByName: string | null;
  /** Ferramentas que o owner ligou ou desligou (o resto segue o padrão do catálogo). */
  toolSettings: Record<string, boolean>;
};

export type McpToolUsage = {
  tool: string;
  calls: number;
  failures: number;
  lastCalledAt: string | null;
};

export type PlatformOrgMcpSettings = {
  available: boolean;
  availableAt: string | null;
  availableByName: string | null;
  enabled: boolean;
  enabledAt: string | null;
  enabledByName: string | null;
  noticeVersion: string | null;
  requestsLast30Days: number;
};

export type McpConnectorGateway = {
  getAuthorizationRequest(authorizationId: string): Promise<McpAuthorizationRequest>;
  /** Devolve a URL de volta para o cliente (com o código). */
  approveAuthorization(authorizationId: string): Promise<string>;
  /** Devolve a URL de volta para o cliente (com access_denied). */
  denyAuthorization(authorizationId: string): Promise<string>;
  /** IDs das orgs em que o usuário pode usar o conector agora. */
  listAllowedOrganizationIds(): Promise<string[]>;
  /** Organizações em que o usuário é owner/admin de fato (sem o acesso amplo do admin do sistema). */
  listMyAdminOrganizationIds(): Promise<string[]>;

  listConnectedClients(): Promise<McpConnectedClient[]>;
  revokeClient(clientId: string): Promise<void>;
  /** Marco "Desconectar todas as minhas IAs" (corta tokens ainda não expirados). */
  markMyClientsDisconnected(): Promise<void>;

  getOrgSettings(organizationId: string): Promise<McpOrgSettings>;
  getOrgUsage(organizationId: string): Promise<McpToolUsage[]>;
  setOrgEnabled(organizationId: string, enabled: boolean, noticeVersion: string | null): Promise<void>;
  disconnectOrganization(organizationId: string): Promise<void>;
  setOrgWriteEnabled(organizationId: string, enabled: boolean): Promise<void>;
  setOrgToolEnabled(organizationId: string, tool: string, enabled: boolean): Promise<void>;

  platformGetOrgSettings(organizationId: string): Promise<PlatformOrgMcpSettings>;
  platformSetOrgAvailable(organizationId: string, available: boolean): Promise<void>;
};
