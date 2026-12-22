import { useCallback, useState } from 'react';
import type { PauseBehavior } from '@kairos/reader/measures';

const PAUSE_BEHAVIOR_KEY = 'leitor-musical:avanco-pausa';

/** O que acontece ao pausar a rolagem automática (guardado no aparelho; padrão: voltar). */
export function usePauseBehavior(): [PauseBehavior, (behavior: PauseBehavior) => void] {
  const [pauseBehavior, setPauseBehavior] = useState<PauseBehavior>(() =>
    localStorage.getItem(PAUSE_BEHAVIOR_KEY) === 'stay' ? 'stay' : 'return',
  );
  const change = useCallback((behavior: PauseBehavior) => {
    setPauseBehavior(behavior);
    try {
      localStorage.setItem(PAUSE_BEHAVIOR_KEY, behavior);
    } catch {
      // Sem espaço: vale até fechar o app.
    }
  }, []);
  return [pauseBehavior, change];
}
