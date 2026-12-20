import type { Session } from '@supabase/supabase-js';
import { authStorage, authStorageKey } from './client';

/** Sessão guardada no aparelho, sem falar com o servidor (o token pode estar vencido). */
export async function readStoredSession(): Promise<Session | null> {
  try {
    const raw = await authStorage.getItem(authStorageKey);
    const session = raw ? (JSON.parse(raw) as Partial<Session>) : null;
    return session?.user?.id && session.access_token && session.refresh_token
      ? (session as Session)
      : null;
  } catch {
    return null;
  }
}

export async function removeStoredSession(): Promise<void> {
  await authStorage.removeItem(authStorageKey);
}
