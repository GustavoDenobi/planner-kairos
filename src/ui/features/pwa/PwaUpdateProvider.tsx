import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { PwaUpdateContext, type PwaUpdateRect, type PwaUpdateState } from '@/ui/features/pwa/PwaUpdateContext';
import { useDevice } from '@/ui/app/AppServicesContext';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const UPDATE_FALLBACK_RELOAD_MS = 6000;

type PwaUpdateProviderProps = {
  children: ReactNode;
};

export function PwaUpdateProvider({ children }: PwaUpdateProviderProps) {
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [deferred, setDeferred] = useState(false);
  const [newVersionBuiltAt, setNewVersionBuiltAt] = useState<string | null>(null);
  const [deferredFrom, setDeferredFrom] = useState<PwaUpdateRect | null>(null);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | undefined>(undefined);
  const cleanupRef = useRef<(() => void) | undefined>(undefined);
  const { isNative } = useDevice();

  useEffect(() => {
    // No app nativo o código vem embutido e é atualizado pela loja: sem service worker.
    if (isNative || !('serviceWorker' in navigator)) {
      return;
    }

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedsRefresh(true);
        // O servidor já serve o deploy novo. O parâmetro evita a cópia pré-carregada pelo service worker antigo.
        void fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
          .then((response) => (response.ok ? response.json() : null))
          .then((data: { builtAt?: unknown } | null) => {
            if (typeof data?.builtAt === 'string') {
              setNewVersionBuiltAt(data.builtAt);
            }
          })
          .catch(() => {});
      },
      onRegisteredSW(_swUrl, registration) {
        cleanupRef.current?.();

        if (!registration) {
          return;
        }

        const checkForUpdates = () => {
          void registration.update().catch(() => {});
        };

        const interval = window.setInterval(checkForUpdates, UPDATE_CHECK_INTERVAL_MS);
        const onVisibilityChange = () => {
          if (document.visibilityState === 'visible') {
            checkForUpdates();
          }
        };

        window.addEventListener('focus', checkForUpdates);
        document.addEventListener('visibilitychange', onVisibilityChange);

        cleanupRef.current = () => {
          window.clearInterval(interval);
          window.removeEventListener('focus', checkForUpdates);
          document.removeEventListener('visibilitychange', onVisibilityChange);
        };
      },
    });

    updateSWRef.current = updateSW;

    return () => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
    };
  }, [isNative]);

  const update = useCallback(() => {
    setUpdating(true);

    // A tela "Atualizando" só sai com um reload. Garante que ele aconteça mesmo se o ciclo do
    // vite-plugin-pwa falhar (worker em espera sumiu, outra janela já trocou, app suspenso no iOS).
    let reloaded = false;
    const reload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', reload);
      void navigator.serviceWorker
        .getRegistration()
        .then((registration) => registration?.waiting?.postMessage({ type: 'SKIP_WAITING' }))
        .catch(() => {});
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reload();
    });
    window.setTimeout(reload, UPDATE_FALLBACK_RELOAD_MS);

    void updateSWRef.current?.(true)?.catch(() => reload());
  }, []);

  const defer = useCallback((from: PwaUpdateRect | null) => {
    setDeferredFrom(from);
    setDeferred(true);
  }, []);

  const clearDeferredFrom = useCallback(() => setDeferredFrom(null), []);

  const value = useMemo<PwaUpdateState>(
    () => ({ needsRefresh, deferred, updating, newVersionBuiltAt, deferredFrom, update, defer, clearDeferredFrom }),
    [needsRefresh, deferred, updating, newVersionBuiltAt, deferredFrom, update, defer, clearDeferredFrom],
  );

  // O aviso em si (modal, animação e tela "Atualizando") é desenhado por PwaUpdatePrompt,
  // dentro do roteador, para saber se o usuário está num leitor de partitura.
  return <PwaUpdateContext.Provider value={value}>{children}</PwaUpdateContext.Provider>;
}
