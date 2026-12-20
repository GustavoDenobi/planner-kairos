import type {
  AuthGateway,
  AuthSession,
  AuthUser,
  InviteSignUpInput,
  InviteSignUpError,
  MusicianClaimSignUpError,
  MusicianClaimSignUpInput,
} from '@/application/ports/auth-gateway';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { isBrowserOnline } from '@/application/offline/file-cache-use-cases';
import {
  isNativeApp,
  NATIVE_OAUTH_REDIRECT,
  openNativeOAuth,
} from '@/infrastructure/device/native-app';
import { supabase } from './client';
import { readStoredSession, removeStoredSession } from './stored-session';

/** Sem resposta do servidor, a saída vale só neste aparelho. */
const SIGN_OUT_TIMEOUT_MS = 4_000;

function mapUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    user_metadata: user.user_metadata as Record<string, unknown>,
  };
}

function toAuthSession(session: Session): AuthSession {
  return {
    user: mapUser(session.user),
    accessToken: session.access_token,
  };
}

export function isAccessTokenExpired(accessToken: string, nowMs = Date.now()): boolean {
  const payloadSegment = accessToken.split('.')[1];
  if (!payloadSegment) {
    return true;
  }

  try {
    const padded = payloadSegment
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(payloadSegment.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    return typeof payload.exp === 'number' && payload.exp * 1000 <= nowMs;
  } catch {
    return true;
  }
}

function mapInviteSignUpError(data: unknown): InviteSignUpError {
  if (data && typeof data === 'object' && 'error' in data) {
    const error = String((data as { error: string }).error);
    if (error === 'email_taken' || error === 'invalid_invite' || error === 'invite_exhausted') {
      return error;
    }
  }

  return 'signup_failed';
}

function mapMusicianClaimSignUpError(data: unknown): MusicianClaimSignUpError {
  if (data && typeof data === 'object' && 'error' in data) {
    const error = String((data as { error: string }).error);
    if (
      error === 'email_taken' ||
      error === 'not_found' ||
      error === 'already_claimed'
    ) {
      return error;
    }
  }

  return 'signup_failed';
}

function shouldPreserveSessionOffline(event: AuthChangeEvent): boolean {
  return event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED';
}

export function createAuthGateway(): AuthGateway {
  let lastKnownSession: AuthSession | null = null;
  const listeners = new Set<(session: AuthSession | null) => void>();

  const gateway: AuthGateway = {
    async signIn(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.session) {
        return null;
      }
      lastKnownSession = toAuthSession(data.session);
      return lastKnownSession;
    },

    async signUp(email, password, displayName) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName } },
      });
      if (error) {
        return null;
      }
      if (data.session) {
        lastKnownSession = toAuthSession(data.session);
        return lastKnownSession;
      }
      if (data.user) {
        return gateway.signIn(email, password);
      }
      return null;
    },

    async signUpForInvite({ token, email, password, displayName }: InviteSignUpInput) {
      const { data, error } = await supabase.functions.invoke('invite-signup', {
        body: { token, email, password, displayName },
      });

      if (error || !data || typeof data !== 'object' || !('ok' in data) || !(data as { ok: boolean }).ok) {
        return { ok: false, error: mapInviteSignUpError(data) };
      }

      const session = await gateway.signIn(email, password);
      if (!session) {
        return { ok: false, error: 'signup_failed' };
      }

      return { ok: true, session };
    },

    async signUpForMusicianClaim({
      claimToken,
      email,
      password,
      displayName,
    }: MusicianClaimSignUpInput) {
      const { data, error } = await supabase.functions.invoke('musician-claim-signup', {
        body: { token: claimToken, email, password, displayName },
      });

      if (error || !data || typeof data !== 'object' || !('ok' in data) || !(data as { ok: boolean }).ok) {
        return { ok: false, error: mapMusicianClaimSignUpError(data) };
      }

      const session = await gateway.signIn(email, password);
      if (!session) {
        return { ok: false, error: 'signup_failed' };
      }

      return { ok: true, session };
    },

    async signOut() {
      lastKnownSession = null;
      // Só este aparelho: o padrão ('global') encerra a sessão do usuário em
      // todos os aparelhos, e os outros seguem com um token sem sessão que as
      // edge functions recusam até expirar.
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, SIGN_OUT_TIMEOUT_MS)),
      ]);
      // Sem rede o supabase-js mantém a sessão guardada, e o app abriria logado de novo.
      if (await readStoredSession()) {
        await removeStoredSession();
        listeners.forEach((listener) => listener(null));
      }
    },

    async getSession() {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        if (isBrowserOnline() && isAccessTokenExpired(data.session.access_token)) {
          const { data: refreshed } = await supabase.auth.refreshSession();
          if (refreshed.session) {
            lastKnownSession = toAuthSession(refreshed.session);
            return lastKnownSession;
          }

          lastKnownSession = null;
          return null;
        }

        lastKnownSession = toAuthSession(data.session);
        return lastKnownSession;
      }

      if (!isBrowserOnline() && lastKnownSession) {
        return lastKnownSession;
      }

      return null;
    },

    async getStoredSession() {
      const stored = await readStoredSession();
      if (!stored) {
        return null;
      }
      lastKnownSession = toAuthSession(stored);
      return lastKnownSession;
    },

    onAuthStateChange(callback) {
      listeners.add(callback);
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (session) {
          lastKnownSession = toAuthSession(session);
          callback(lastKnownSession);
          return;
        }

        if (!isBrowserOnline() && lastKnownSession && shouldPreserveSessionOffline(event)) {
          callback(lastKnownSession);
          return;
        }

        if (event === 'SIGNED_OUT') {
          lastKnownSession = null;
          callback(null);
          return;
        }

        // Sem sessão, mas sem recusa: se ela continua guardada, o servidor só não respondeu.
        void readStoredSession().then((stored) => {
          if (!stored) {
            lastKnownSession = null;
            callback(null);
          }
        });
      });
      return () => {
        listeners.delete(callback);
        data.subscription.unsubscribe();
      };
    },

    async signInWithGoogle(redirectTo) {
      if (isNativeApp()) {
        // O Google recusa login dentro de WebView: abre no navegador do sistema.
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: NATIVE_OAUTH_REDIRECT, skipBrowserRedirect: true },
        });
        return { ok: !error && data.url ? await openNativeOAuth(data.url) : false };
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      return error ? { ok: false } : { ok: true };
    },
  };

  return gateway;
}
