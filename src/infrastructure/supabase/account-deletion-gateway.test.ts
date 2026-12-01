import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockFunctionsInvoke = vi.fn();

vi.mock('./client', () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => mockFunctionsInvoke(...args),
    },
  },
}));

import {
  createAccountDeletionGateway,
  mapAccountDeletionResponse,
} from '@/infrastructure/supabase/account-deletion-gateway';

describe('mapAccountDeletionResponse', () => {
  it('maps success', () => {
    expect(mapAccountDeletionResponse({ ok: true })).toEqual({ ok: true });
  });

  it('maps sole_owner with organization names', () => {
    expect(
      mapAccountDeletionResponse({ error: 'sole_owner', organizations: ['Coral', 3] }),
    ).toEqual({ ok: false, error: 'sole_owner', organizations: ['Coral'] });
  });

  it('maps unknown errors and empty bodies to failed', () => {
    expect(mapAccountDeletionResponse({ error: 'internal_error' })).toEqual({
      ok: false,
      error: 'failed',
    });
    expect(mapAccountDeletionResponse(null)).toEqual({ ok: false, error: 'failed' });
  });
});

describe('createAccountDeletionGateway', () => {
  beforeEach(() => {
    mockFunctionsInvoke.mockReset();
  });

  it('invokes the edge function with the confirmation word', async () => {
    mockFunctionsInvoke.mockResolvedValue({ data: { ok: true }, error: null });

    const result = await createAccountDeletionGateway().deleteOwnAccount('EXCLUIR');

    expect(mockFunctionsInvoke).toHaveBeenCalledWith('delete-own-account', {
      body: { confirmation: 'EXCLUIR' },
    });
    expect(result).toEqual({ ok: true });
  });

  it('reads the error code from a non-2xx response body', async () => {
    const response = new Response(JSON.stringify({ error: 'platform_admin' }), { status: 409 });
    mockFunctionsInvoke.mockResolvedValue({ data: null, error: { context: response } });

    const result = await createAccountDeletionGateway().deleteOwnAccount('EXCLUIR');

    expect(result).toEqual({ ok: false, error: 'platform_admin' });
  });

  it('reports failed when the request throws', async () => {
    mockFunctionsInvoke.mockRejectedValue(new Error('offline'));

    const result = await createAccountDeletionGateway().deleteOwnAccount('EXCLUIR');

    expect(result).toEqual({ ok: false, error: 'failed' });
  });
});
