import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

/** Precisa estar em Auth → URL Configuration → Redirect URLs no Supabase e no AndroidManifest. */
export const NATIVE_OAUTH_REDIRECT = 'com.d9digital.plannermusical://auth/callback';

/** O link de retorno chega logo depois (ou antes) de o navegador fechar. */
const OAUTH_RETURN_GRACE_MS = 2000;

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** Caminho interno equivalente ao link de retorno do login; `null` para qualquer outro link. */
export function oauthCallbackPath(url: string): string | null {
  const [base, query = ''] = url.split('#')[0].split('?');
  if (base !== NATIVE_OAUTH_REDIRECT) {
    return null;
  }
  const received = new URLSearchParams(query);
  const params = new URLSearchParams();
  for (const key of ['code', 'error', 'error_code', 'error_description']) {
    const value = received.get(key);
    if (value) {
      params.set(key, value);
    }
  }
  return `/auth/callback?${params.toString()}`;
}

/**
 * Abre o login no navegador do sistema. Se der certo, a página recarrega em `/auth/callback`
 * (ver `registerNativeAppEvents`); devolve `false` se a pessoa fechar sem concluir.
 */
export async function openNativeOAuth(url: string): Promise<boolean> {
  let finish: (result: boolean) => void = () => {};
  const closed = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const listener = await Browser.addListener('browserFinished', () => {
    window.setTimeout(() => finish(false), OAUTH_RETURN_GRACE_MS);
  });
  try {
    await Browser.open({ url });
    return await closed;
  } catch {
    return false;
  } finally {
    void listener.remove();
  }
}

export function registerNativeAppEvents(): void {
  void App.addListener('appUrlOpen', ({ url }) => {
    const path = oauthCallbackPath(url);
    if (path) {
      // Recarrega em vez de navegar: o Supabase troca o código pela sessão ao iniciar.
      window.location.replace(path);
    }
  });

  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      void App.minimizeApp();
    }
  });
}
