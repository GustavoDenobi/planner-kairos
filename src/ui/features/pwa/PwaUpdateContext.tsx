import { createContext, useContext } from 'react';

export type PwaUpdateRect = { top: number; left: number; width: number; height: number };

export type PwaUpdateState = {
  /** Há uma versão nova esperando para ser aplicada. */
  needsRefresh: boolean;
  /** O usuário escolheu "Depois": o aviso fica no menu/barra até ele atualizar. */
  deferred: boolean;
  updating: boolean;
  /** Horário do deploy da versão nova (ISO), quando o servidor informa. */
  newVersionBuiltAt: string | null;
  /** Retângulo do aviso no momento em que foi adiado, para a animação até o menu. */
  deferredFrom: PwaUpdateRect | null;
  update: () => void;
  defer: (from: PwaUpdateRect | null) => void;
  clearDeferredFrom: () => void;
};

const inactiveState: PwaUpdateState = {
  needsRefresh: false,
  deferred: false,
  updating: false,
  newVersionBuiltAt: null,
  deferredFrom: null,
  update: () => {},
  defer: () => {},
  clearDeferredFrom: () => {},
};

export const PwaUpdateContext = createContext<PwaUpdateState>(inactiveState);

export function usePwaUpdate(): PwaUpdateState {
  return useContext(PwaUpdateContext);
}

/** Atualização adiada e ainda pendente: mostra o aviso no menu ou na barra. */
export function usePwaUpdatePending(): boolean {
  const { needsRefresh, deferred } = usePwaUpdate();
  return needsRefresh && deferred;
}

/** Marca o elemento para onde o aviso "voa" ao ser adiado. */
export const PWA_UPDATE_TARGET_ATTR = 'data-pwa-update-target';
