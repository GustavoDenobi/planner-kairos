import { useEffect, type RefObject } from 'react';

/** Ao voltar para o app, só consulta de novo depois deste intervalo. */
const REFRESH_ON_RETURN_MS = 60_000;

export function useRefreshOnReturn(
  enabled: boolean,
  lastLoadRef: RefObject<number>,
  refresh: () => void,
): void {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    function handleReturn() {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastLoadRef.current > REFRESH_ON_RETURN_MS
      ) {
        refresh();
      }
    }
    document.addEventListener('visibilitychange', handleReturn);
    return () => document.removeEventListener('visibilitychange', handleReturn);
  }, [enabled, lastLoadRef, refresh]);
}
