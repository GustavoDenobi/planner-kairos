import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';

import { normalizeEnvUrl } from '@/domain/shared';
import { connectionFetch, createServerPing } from './connection-fetch';

const url = normalizeEnvUrl(import.meta.env.VITE_SUPABASE_URL ?? '');
const anonKey = normalizeEnvUrl(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '');

if (!url || !anonKey) {
  throw new Error('Missing Supabase env vars: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY');
}

/**
 * No app nativo a sessão fica no armazenamento do sistema (SharedPreferences /
 * UserDefaults), que é mais durável que o localStorage do WebView.
 * O login com Google volta por um link do app, então usa PKCE: o link traz só um código.
 */
const nativeAuthStorage: SupportedStorage = {
  async getItem(key) {
    const { value } = await Preferences.get({ key });
    return value;
  },
  async setItem(key, value) {
    await Preferences.set({ key, value });
  },
  async removeItem(key) {
    await Preferences.remove({ key });
  },
};

const isNative = Capacitor.isNativePlatform();

const browserAuthStorage: SupportedStorage = {
  getItem: (key) => globalThis.localStorage?.getItem(key) ?? null,
  setItem: (key, value) => globalThis.localStorage?.setItem(key, value),
  removeItem: (key) => globalThis.localStorage?.removeItem(key),
};

export const authStorage = isNative ? nativeAuthStorage : browserAuthStorage;
/** Mesma chave que o supabase-js usa por padrão; explícita para ler a sessão sem rede. */
export const authStorageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;

export const pingServer = createServerPing(url, anonKey);

// Tipado com Database após gerar tipos: createClient<Database>(url, anonKey)
export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: authStorageKey,
    ...(isNative ? { storage: nativeAuthStorage, flowType: 'pkce' as const } : {}),
  },
  global: { fetch: connectionFetch },
  storage: {
    // Direct storage host — required for reliable uploads (esp. PDFs > ~6 MB).
    useNewHostname: true,
  },
});
