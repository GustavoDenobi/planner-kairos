import { useCallback, useEffect, useRef, useState } from 'react';
import {
  detectPwaInstallContextFromWindow,
  shouldShowPwaInstallPrompt,
  type PwaInstallContextKind,
} from '@/ui/features/pwa/detect-pwa-install-context';
import { dismissPwaInstall, isPwaInstallDismissed } from '@/ui/features/pwa/pwa-install-storage';
import { useDevice } from '@/ui/app/AppServicesContext';

export type PwaInstallState = {
  kind: PwaInstallContextKind;
  /** Dá para instalar neste navegador (atalhos fixos: menu lateral e "Mais"). */
  installable: boolean;
  /** Banner do celular: instalável e não dispensado nos últimos 30 dias. */
  visible: boolean;
  modalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  dismissBanner: () => void;
  promptNativeInstall: () => Promise<void>;
};

export function usePwaInstall(): PwaInstallState {
  const { isNative } = useDevice();
  // Dentro do app da loja o app já está instalado: nada de banner/atalho de instalação.
  const [kind, setKind] = useState<PwaInstallContextKind>(() =>
    isNative
      ? 'installed'
      : typeof window === 'undefined'
        ? 'unsupported'
        : detectPwaInstallContextFromWindow(),
  );
  const [dismissed, setDismissed] = useState(() =>
    typeof window === 'undefined' ? false : isPwaInstallDismissed(),
  );
  const [modalOpen, setModalOpen] = useState(false);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isNative) {
      return;
    }

    function handleBeforeInstallPrompt(event: BeforeInstallPromptEvent) {
      event.preventDefault();
      deferredPromptRef.current = event;
      setKind((current) =>
        current === 'installed' || current === 'samsung-internet' ? current : 'native',
      );
    }

    function handleAppInstalled() {
      deferredPromptRef.current = null;
      setKind('installed');
      setModalOpen(false);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [isNative]);

  const openModal = useCallback(() => {
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const dismissBanner = useCallback(() => {
    dismissPwaInstall();
    setDismissed(true);
    setModalOpen(false);
  }, []);

  const promptNativeInstall = useCallback(async () => {
    const deferredPrompt = deferredPromptRef.current;
    if (!deferredPrompt) {
      return;
    }

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPromptRef.current = null;
      if (choice.outcome === 'accepted') {
        setKind('installed');
        setModalOpen(false);
      }
    } catch {
      deferredPromptRef.current = null;
    }
  }, []);

  const installable = shouldShowPwaInstallPrompt(kind);

  return {
    kind,
    installable,
    visible: !dismissed && installable,
    modalOpen,
    openModal,
    closeModal,
    dismissBanner,
    promptNativeInstall,
  };
}
