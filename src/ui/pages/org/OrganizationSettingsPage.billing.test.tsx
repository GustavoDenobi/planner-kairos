import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ isNative: false }));
const services = vi.hoisted(() => ({
  identity: {
    getOrganizationBillingOverview: vi.fn(async () => ({
      ok: true,
      value: {
        amountCents: 9900,
        cycleMonths: 1,
        nextDueDate: '2099-01-10',
        graceDays: 5,
        pixKey: 'pix@exemplo.com',
        pixRecipientName: null,
        instructions: null,
        recentPayments: [],
      },
    })),
    getOrganizationPlanOverview: vi.fn(async () => ({ ok: false, error: 'x' })),
  },
  mcp: {
    getOrgSettings: vi.fn(async () => ({ ok: true, value: { available: false, enabled: false } })),
    listConnectedClients: vi.fn(async () => ({ ok: true, value: [] })),
    getUsage: vi.fn(async () => ({ ok: true, value: [] })),
  },
  organizations: [{ id: 'o1', slug: 'org', name: 'Org', roles: ['owner'], rules: null }],
}));

vi.mock('@/ui/app/AppServicesContext', () => ({
  useDevice: () => ({ isNative: state.isNative, os: state.isNative ? 'android' : 'web' }),
  useIdentity: () => services.identity,
  useOffline: () => ({}),
  useMcpConnector: () => services.mcp,
}));
vi.mock('@/ui/app/OrgProvider', () => ({
  useOrg: () => ({ organizations: services.organizations, refreshOrganizations: vi.fn() }),
}));
vi.mock('@/ui/hooks/useIsOrgAdmin', () => ({ useIsOrgAdmin: () => true }));
vi.mock('@/ui/components/OrgAvatar', () => ({ OrgAvatar: () => null }));
vi.mock('@/ui/features/instruments/LoanTermsEditor', () => ({ LoanTermsEditor: () => null }));

import { McpConnectorSection } from '@/ui/features/org/McpConnectorSection';
import { OrganizationSettingsPage } from './OrganizationSettingsPage';

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/org/configuracao']}>
      <Routes>
        <Route path="/:orgSlug/configuracao" element={<OrganizationSettingsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('cobrança só no site', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('mostra o pagamento e o Pix no site', async () => {
    state.isNative = false;
    renderPage();
    expect(await screen.findByText('pix@exemplo.com')).toBeTruthy();
    expect(screen.getByText('Pagamento')).toBeTruthy();
  });

  it('não mostra nem busca a cobrança no app', async () => {
    state.isNative = true;
    renderPage();
    await vi.waitFor(() => expect(services.identity.getOrganizationPlanOverview).toHaveBeenCalled());
    expect(screen.queryByText('Pagamento')).toBeNull();
    expect(services.identity.getOrganizationBillingOverview).not.toHaveBeenCalled();
  });

  it('só convida a contratar o conector no site', async () => {
    state.isNative = false;
    const { unmount } = render(<McpConnectorSection organizationId="o1" isOwner />);
    expect(await screen.findByText('Quero usar')).toBeTruthy();
    unmount();

    state.isNative = true;
    render(<McpConnectorSection organizationId="o1" isOwner />);
    expect(await screen.findByText('Não disponível')).toBeTruthy();
    expect(screen.queryByText('Quero usar')).toBeNull();
    expect(screen.queryByText(/contratado/)).toBeNull();
  });
});
