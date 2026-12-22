import { useCallback, useState } from 'react';

const HIGHLIGHT_PLAYING_KEY = 'leitor-musical:avanco-destaque';

/** Pintar o compasso que toca na rolagem automática (guardado no aparelho; padrão: sim). */
export function useHighlightPlaying(): [boolean, (on: boolean) => void] {
  const [highlightPlaying, setHighlightPlaying] = useState(
    () => localStorage.getItem(HIGHLIGHT_PLAYING_KEY) !== 'false',
  );
  const change = useCallback((on: boolean) => {
    setHighlightPlaying(on);
    try {
      localStorage.setItem(HIGHLIGHT_PLAYING_KEY, String(on));
    } catch {
      // Sem espaço: vale até fechar o app.
    }
  }, []);
  return [highlightPlaying, change];
}
