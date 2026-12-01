import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';

import { normalizeEnvUrl } from '@/domain/shared';

const url = normalizeEnvUrl(import.meta.env.VITE_SUPABASE_URL ?? '');
const anonKey = normalizeEnvUrl(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '');

if (!url || !anonKey) {
  throw new Error('Missing Supabase env vars: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY');
}

/**
 * No app nativo a sessão fica no armazenamento do sistema (SharedPreferences /
 * UserDefaults), que é mais durável que o localStorage do WebView.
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

// Tipado com Database após gerar tipos: createClient<Database>(url, anonKey)
export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    ...(Capacitor.isNativePlatform() ? { storage: nativeAuthStorage } : {}),
  },
  storage: {
    // Direct storage host — required for reliable uploads (esp. PDFs > ~6 MB).
    useNewHostname: true,
  },
});
