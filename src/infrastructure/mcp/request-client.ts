import { AsyncLocalStorage } from 'node:async_hooks';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Client Supabase da requisição MCP atual.
 *
 * No pacote do servidor (vite.mcp.ts), `src/infrastructure/supabase/client.ts` é trocado
 * por este módulo. Assim os repositórios do app rodam sem mudança, mas cada requisição
 * usa o access token OAuth do próprio usuário (RLS normal, nunca service role).
 * O AsyncLocalStorage isola requisições simultâneas na mesma instância.
 */
const storage = new AsyncLocalStorage<SupabaseClient>();

export function createRequestClient(url: string, anonKey: string, accessToken: string): SupabaseClient {
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function runWithRequestClient<T>(client: SupabaseClient, fn: () => Promise<T>): Promise<T> {
  return storage.run(client, fn);
}

export function currentRequestClient(): SupabaseClient {
  const client = storage.getStore();
  if (!client) {
    throw new Error('mcp_request_client_missing');
  }
  return client;
}

/** Mesmo nome exportado por `infrastructure/supabase/client.ts`. */
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    const client = currentRequestClient();
    const value = Reflect.get(client, property, client) as unknown;
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(client) : value;
  },
});
