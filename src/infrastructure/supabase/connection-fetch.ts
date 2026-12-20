import { reportServerResponse, reportServerSilence } from '@/application/offline/connection';

const PING_TIMEOUT_MS = 4_000;
/** Uma chamada sem resposta por este tempo pede um ping (envios grandes podem só estar lentos). */
const SLOW_REQUEST_MS = 6_000;

/** `fetch` do cliente Supabase: cada resposta ou falha atualiza o estado de conexão. */
export const connectionFetch: typeof fetch = async (input, init) => {
  const slowTimer = setTimeout(reportServerSilence, SLOW_REQUEST_MS);
  try {
    const response = await fetch(input, init);
    reportServerResponse();
    return response;
  } catch (error) {
    if (!init?.signal?.aborted) {
      reportServerSilence();
    }
    throw error;
  } finally {
    clearTimeout(slowTimer);
  }
};

/** Confere o conteúdo: Wi-Fi com tela de cadastro responde "ok" a qualquer endereço. */
export function createServerPing(url: string, anonKey: string) {
  return async (): Promise<boolean> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
    try {
      const response = await fetch(`${url}/auth/v1/health`, {
        headers: { apikey: anonKey },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        return false;
      }
      const body = (await response.json()) as { name?: string };
      return body.name === 'GoTrue';
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
}
