import { useEffect } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGoBack } from '@kairos/ui/useGoBack';

const HOME = '/repertorio';
const OTHER_TABS = ['/setlist', '/ferramentas'];

/** Fecha a janela que estiver na frente, pelo fundo dela, que também é um botão. */
function closeTopModal(): boolean {
  const top = [...document.querySelectorAll('[data-modal-overlay]')].at(-1);
  // Sem botão, a janela está ocupada (salvando ou importando): voltar não faz nada.
  top?.querySelector<HTMLButtonElement>(':scope > button')?.click();
  return top !== undefined;
}

/** Desiste de marcar uma posição na partitura (sumário e atalhos). */
function cancelScorePick(): boolean {
  const button = document.querySelector<HTMLButtonElement>('[data-score-pick-cancel]');
  button?.click();
  return button !== null;
}

/** Botão voltar do Android: fecha a janela aberta, volta à tela anterior ou à primeira aba e, nela, minimiza o app. */
export function useAndroidBackButton(): void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const goBack = useGoBack(HOME);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    const listener = CapacitorApp.addListener('backButton', () => {
      if (closeTopModal() || cancelScorePick()) {
        return;
      }
      if (pathname === HOME) {
        void CapacitorApp.minimizeApp();
      } else if (OTHER_TABS.includes(pathname)) {
        navigate(HOME, { replace: true });
      } else {
        goBack();
      }
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [goBack, navigate, pathname]);
}
