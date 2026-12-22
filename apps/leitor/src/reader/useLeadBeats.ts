import { useCallback, useState } from 'react';

const LEAD_BEATS_KEY = 'leitor-musical:avanco-antecipa';
/** Por padrão a próxima linha aparece um tempo antes do fim. */
const DEFAULT_LEAD_BEATS = 1;

/** Quantos tempos antes do fim da linha a tela avança (guardado no aparelho). */
export function useLeadBeats(): [number, (value: number) => void] {
  const [leadBeats, setLeadBeats] = useState(() => {
    const stored = localStorage.getItem(LEAD_BEATS_KEY);
    const value = stored === null ? DEFAULT_LEAD_BEATS : Number(stored);
    return Number.isFinite(value) && value >= 0 ? value : DEFAULT_LEAD_BEATS;
  });
  const change = useCallback((value: number) => {
    setLeadBeats(value);
    try {
      localStorage.setItem(LEAD_BEATS_KEY, String(value));
    } catch {
      // Sem espaço: vale até fechar o app.
    }
  }, []);
  return [leadBeats, change];
}
