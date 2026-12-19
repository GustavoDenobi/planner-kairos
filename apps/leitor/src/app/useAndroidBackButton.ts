import { useEffect } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGoBack } from '@kairos/ui/useGoBack';

const HOME = '/repertorio';

/** Botão voltar do Android: sai da partitura, volta à primeira aba e, nela, minimiza o app. */
export function useAndroidBackButton(): void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const goBack = useGoBack(HOME);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    const listener = CapacitorApp.addListener('backButton', () => {
      if (pathname.startsWith('/partitura/')) {
        goBack();
      } else if (pathname !== HOME) {
        navigate(HOME, { replace: true });
      } else {
        void CapacitorApp.minimizeApp();
      }
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [goBack, navigate, pathname]);
}
