import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { AuthSession } from '@/application/ports/auth-gateway';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

const mockGetSession = vi.fn();
const mockRefreshSession = vi.fn();
const mockSignOut = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignInWithOAuth = vi.fn();
const mockFunctionsInvoke = vi.fn();

vi.mock('./client', () => ({
  supabase: {
    auth: {
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signInWithOAuth: (...args: unknown[]) => mockSignInWithOAuth(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
      getSession: (...args: unknown[]) => mockGetSession(...args),
      refreshSession: (...args: unknown[]) => mockRefreshSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
    },
    functions: {
      invoke: (...args: unknown[]) => mockFunctionsInvoke(...args),
    },
  },
}));

const mockReadStoredSession = vi.fn();
const mockRemoveStoredSession = vi.fn();
vi.mock('./stored-session', () => ({
  readStoredSession: () => mockReadStoredSession(),
  removeStoredSession: () => mockRemoveStoredSession(),
}));

import { createAuthGateway, isAccessTokenExpired } from '@/infrastructure/supabase/auth-gateway';

function encodeJwt(payload: object): string {
  const header = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload));
  return `${header}.${body}.sig`;
}

function createSupabaseSession(accessToken?: string): Session {
  return {
    access_token:
      accessToken ?? encodeJwt({ exp: Math.floor(Date.now() / 1000) + 3600, sub: 'user-1' }),
    refresh_token: 'refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: 'user-1',
      email: 'musico@example.com',
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    },
  };
}

describe('auth-gateway offline session preservation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockRefreshSession.mockResolvedValue({ data: { session: null } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns last known session when getSession is empty offline', async () => {
    const gateway = createAuthGateway();
    const session = createSupabaseSession();

    mockGetSession.mockResolvedValueOnce({ data: { session } });
    await gateway.getSession();

    vi.stubGlobal('navigator', { onLine: false });
    mockGetSession.mockResolvedValueOnce({ data: { session: null } });

    const offlineSession = await gateway.getSession();
    expect(offlineSession?.user.id).toBe('user-1');
  });

  it('keeps session on SIGNED_OUT while offline', () => {
    const gateway = createAuthGateway();
    const received: AuthSession[] = [];

    mockOnAuthStateChange.mockImplementation(
      (handler: (event: AuthChangeEvent, session: Session | null) => void) => {
        handler('SIGNED_IN', createSupabaseSession());
        vi.stubGlobal('navigator', { onLine: false });
        handler('SIGNED_OUT', null);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    );

    gateway.onAuthStateChange((session) => {
      if (session) {
        received.push(session);
      }
    });

    expect(received).toHaveLength(2);
    expect(received[1]?.user.id).toBe('user-1');
  });

  it('clears session on SIGNED_OUT while online', () => {
    const gateway = createAuthGateway();
    const received: (AuthSession | null)[] = [];

    vi.stubGlobal('navigator', { onLine: true });

    mockOnAuthStateChange.mockImplementation(
      (handler: (event: AuthChangeEvent, session: Session | null) => void) => {
        handler('SIGNED_IN', createSupabaseSession());
        handler('SIGNED_OUT', null);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    );

    gateway.onAuthStateChange((session) => {
      received.push(session);
    });

    expect(received[0]?.user.id).toBe('user-1');
    expect(received[1]).toBeNull();
  });
});

describe('auth-gateway expired access token', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockRefreshSession.mockResolvedValue({ data: { session: null } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects expired jwt payload', () => {
    const expired = encodeJwt({ exp: Math.floor(Date.now() / 1000) - 60 });
    const valid = encodeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });

    expect(isAccessTokenExpired(expired)).toBe(true);
    expect(isAccessTokenExpired(valid)).toBe(false);
    expect(isAccessTokenExpired('not-a-jwt')).toBe(true);
  });

  it('refreshes expired session while online', async () => {
    const gateway = createAuthGateway();
    const expired = createSupabaseSession(encodeJwt({ exp: Math.floor(Date.now() / 1000) - 60 }));
    const refreshed = createSupabaseSession();

    vi.stubGlobal('navigator', { onLine: true });
    mockGetSession.mockResolvedValueOnce({ data: { session: expired } });
    mockRefreshSession.mockResolvedValueOnce({ data: { session: refreshed } });

    const session = await gateway.getSession();
    expect(session?.accessToken).toBe(refreshed.access_token);
    expect(mockRefreshSession).toHaveBeenCalledOnce();
  });

  it('returns null when expired refresh fails while online', async () => {
    const gateway = createAuthGateway();
    const expired = createSupabaseSession(encodeJwt({ exp: Math.floor(Date.now() / 1000) - 60 }));

    vi.stubGlobal('navigator', { onLine: true });
    mockGetSession.mockResolvedValueOnce({ data: { session: expired } });
    mockRefreshSession.mockResolvedValueOnce({ data: { session: null } });

    const session = await gateway.getSession();
    expect(session).toBeNull();
  });

  it('keeps expired session while offline without refreshing', async () => {
    const gateway = createAuthGateway();
    const expired = createSupabaseSession(encodeJwt({ exp: Math.floor(Date.now() / 1000) - 60 }));

    vi.stubGlobal('navigator', { onLine: false });
    mockGetSession.mockResolvedValueOnce({ data: { session: expired } });

    const session = await gateway.getSession();
    expect(session?.user.id).toBe('user-1');
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });
});

describe('auth-gateway invite signup errors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  it('maps function body errors even when invoke returns an HTTP error', async () => {
    mockFunctionsInvoke.mockResolvedValueOnce({
      data: { error: 'invalid_invite' },
      error: { message: 'Edge Function returned a non-2xx status code' },
    });

    const gateway = createAuthGateway();
    const result = await gateway.signUpForInvite({
      token: 'token',
      email: 'musico@example.com',
      password: 'secret1',
      displayName: 'Músico',
    });

    expect(result).toEqual({ ok: false, error: 'invalid_invite' });
  });
});

describe('auth-gateway google oauth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  it('starts google oauth with redirect url', async () => {
    mockSignInWithOAuth.mockResolvedValueOnce({ error: null });

    const gateway = createAuthGateway();
    const result = await gateway.signInWithGoogle('http://localhost:5173/auth/callback');

    expect(result).toEqual({ ok: true });
    expect(mockSignInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'http://localhost:5173/auth/callback' },
    });
  });

  it('returns failure when oauth redirect fails', async () => {
    mockSignInWithOAuth.mockResolvedValueOnce({ error: { message: 'provider_disabled' } });

    const gateway = createAuthGateway();
    const result = await gateway.signInWithGoogle('http://localhost:5173/auth/callback');

    expect(result).toEqual({ ok: false });
  });
});

describe('auth-gateway stored session', () => {
  let emit: (event: AuthChangeEvent, session: Session | null) => void = () => {};

  beforeEach(() => {
    vi.clearAllMocks();
    mockReadStoredSession.mockResolvedValue(null);
    mockOnAuthStateChange.mockImplementation((handler: typeof emit) => {
      emit = handler;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
  });

  it('opens with the device session without calling the server', async () => {
    mockReadStoredSession.mockResolvedValue(createSupabaseSession());
    const stored = await createAuthGateway().getStoredSession();
    expect(stored?.user.id).toBe('user-1');
    expect(mockGetSession).not.toHaveBeenCalled();
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it('does not sign out when the server just did not answer', async () => {
    const callback = vi.fn();
    createAuthGateway().onAuthStateChange(callback);
    mockReadStoredSession.mockResolvedValue(createSupabaseSession());
    emit('INITIAL_SESSION', null);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(callback).not.toHaveBeenCalled();
  });

  it('reports no session when the device has none', async () => {
    const callback = vi.fn();
    createAuthGateway().onAuthStateChange(callback);
    emit('INITIAL_SESSION', null);
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(null));
  });

  it('removes the device session when signing out without a server', async () => {
    const callback = vi.fn();
    const gateway = createAuthGateway();
    gateway.onAuthStateChange(callback);
    mockSignOut.mockRejectedValue(new Error('Failed to fetch'));
    mockReadStoredSession.mockResolvedValue(createSupabaseSession());
    await gateway.signOut();
    expect(mockRemoveStoredSession).toHaveBeenCalledOnce();
    expect(callback).toHaveBeenCalledWith(null);
  });
});
