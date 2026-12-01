import { describe, expect, it, vi } from 'vitest';
import type {
  AccountDeletionGateway,
  AccountDeletionResult,
  AuthGateway,
} from '@/application/ports';
import { deleteOwnAccount } from '@/application/identity/delete-own-account';

function createGateway(result: AccountDeletionResult) {
  const deleteOwn = vi.fn<AccountDeletionGateway['deleteOwnAccount']>(async () => result);
  return { gateway: { deleteOwnAccount: deleteOwn } satisfies AccountDeletionGateway, deleteOwn };
}

function createAuth(signOut = vi.fn(async () => {})) {
  return { signOut } as unknown as AuthGateway & { signOut: typeof signOut };
}

describe('deleteOwnAccount', () => {
  it('rejects without calling the server when the confirmation word is wrong', async () => {
    const { gateway, deleteOwn } = createGateway({ ok: true });
    const auth = createAuth();

    const result = await deleteOwnAccount(gateway, auth, 'apagar');

    expect(result).toEqual({ ok: false, error: { error: 'invalid_confirmation' } });
    expect(deleteOwn).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('accepts the confirmation word case-insensitively and with spaces', async () => {
    const { gateway, deleteOwn } = createGateway({ ok: true });
    const auth = createAuth();

    const result = await deleteOwnAccount(gateway, auth, '  excluir ');

    expect(result.ok).toBe(true);
    expect(deleteOwn).toHaveBeenCalledWith('EXCLUIR');
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('still succeeds when signing out fails after the account is gone', async () => {
    const { gateway } = createGateway({ ok: true });
    const auth = createAuth(vi.fn(async () => {
      throw new Error('session not found');
    }));

    const result = await deleteOwnAccount(gateway, auth, 'EXCLUIR');

    expect(result.ok).toBe(true);
  });

  it('keeps the session and reports organizations when the user is the sole owner', async () => {
    const { gateway } = createGateway({
      ok: false,
      error: 'sole_owner',
      organizations: ['Orquestra Kairós'],
    });
    const auth = createAuth();

    const result = await deleteOwnAccount(gateway, auth, 'EXCLUIR');

    expect(result).toEqual({
      ok: false,
      error: { error: 'sole_owner', organizations: ['Orquestra Kairós'] },
    });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('passes through other server errors without signing out', async () => {
    const { gateway } = createGateway({ ok: false, error: 'rate_limited' });
    const auth = createAuth();

    const result = await deleteOwnAccount(gateway, auth, 'EXCLUIR');

    expect(result).toEqual({ ok: false, error: { error: 'rate_limited' } });
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});
