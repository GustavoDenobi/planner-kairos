import { useCallback, useEffect, useRef, useState } from 'react';
import { compareViews, type ViewEntry } from '@/application/offline/view-changes';

const HIGHLIGHT_MS = 2_000;
const NO_KEYS: ReadonlySet<string> = new Set();

type Shown<T> = { context: string; value: T };

export type ReceiveOutcome<T> =
  /** Não havia nada na tela para este contexto. */
  | { result: 'first' }
  /** `withdrew`: havia uma mudança esperando e o servidor voltou ao que está na tela. */
  | { result: 'same'; withdrew: boolean }
  /** Já está na tela. */
  | { result: 'applied'; before: T }
  /** Mudaria a tela sob o dedo do usuário: espera `applyPending`. */
  | { result: 'pending'; before: T };

/**
 * Mostra a cópia do aparelho e recebe a resposta do servidor sem atrapalhar: o que não tira
 * nada do lugar entra sozinho; o que tira espera, se o usuário já mexeu na tela.
 *
 * `context` identifica o que está sendo visto (período, filtros). `describe` lista os itens
 * na ordem em que aparecem.
 */
export function useLocalFirst<T>(describe: (value: T) => ViewEntry[]) {
  const [shown, setShown] = useState<Shown<T> | null>(null);
  const [pending, setPending] = useState<Shown<T> | null>(null);
  const [highlightedKeys, setHighlightedKeys] = useState<ReadonlySet<string>>(NO_KEYS);
  const shownRef = useRef<Shown<T> | null>(null);
  const pendingRef = useRef<Shown<T> | null>(null);
  const engagedRef = useRef(false);
  const describeRef = useRef(describe);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    describeRef.current = describe;
  }, [describe]);

  useEffect(() => {
    const engage = () => {
      engagedRef.current = true;
    };
    const events = ['pointerdown', 'wheel', 'touchmove', 'keydown'] as const;
    events.forEach((name) =>
      window.addEventListener(name, engage, { capture: true, passive: true }),
    );
    return () => {
      events.forEach((name) => window.removeEventListener(name, engage, { capture: true }));
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const keepPending = useCallback((next: Shown<T> | null) => {
    pendingRef.current = next;
    setPending(next);
  }, []);

  const show = useCallback((next: Shown<T>, highlight: string[] = []) => {
    shownRef.current = next;
    setShown(next);
    keepPending(null);
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
    setHighlightedKeys(highlight.length > 0 ? new Set(highlight) : NO_KEYS);
    if (highlight.length > 0) {
      highlightTimerRef.current = setTimeout(() => setHighlightedKeys(NO_KEYS), HIGHLIGHT_MS);
    }
  }, [keepPending]);

  const isShowing = useCallback((context: string) => shownRef.current?.context === context, []);

  /** Primeira imagem de um contexto novo; o que já está na tela nunca volta para a cópia. */
  const showLocal = useCallback(
    (context: string, value: T) => {
      if (shownRef.current?.context !== context) {
        engagedRef.current = false;
        show({ context, value });
      }
    },
    [show],
  );

  /** O mais recente recebido, esteja na tela ou esperando. */
  const getLatest = useCallback(
    () => (pendingRef.current ?? shownRef.current)?.value ?? null,
    [],
  );

  /**
   * `quiet`: mudança feita pelo próprio usuário aqui; entra sem aviso nem destaque.
   * `hold`: há edição em curso que a troca desfaria; espera mesmo se nada saísse do lugar.
   */
  const receive = useCallback(
    (context: string, value: T, options: { quiet?: boolean; hold?: boolean } = {}): ReceiveOutcome<T> => {
      const current = shownRef.current;
      if (!current || current.context !== context) {
        engagedRef.current = false;
        show({ context, value });
        return { result: 'first' };
      }

      if (options.quiet) {
        show({ context, value });
        return { result: 'applied', before: current.value };
      }

      const changes = compareViews(describeRef.current(current.value), describeRef.current(value));
      if (changes.kind === 'same') {
        const withdrew = pendingRef.current !== null;
        keepPending(null);
        return { result: 'same', withdrew };
      }
      if (!options.hold && (changes.kind === 'inPlace' || !engagedRef.current)) {
        show({ context, value }, changes.changedKeys);
        return { result: 'applied', before: current.value };
      }
      keepPending({ context, value });
      return { result: 'pending', before: current.value };
    },
    [show, keepPending],
  );

  const applyPending = useCallback(() => {
    const current = shownRef.current;
    if (!pending || !current || pending.context !== current.context) {
      return;
    }
    const { changedKeys } = compareViews(
      describeRef.current(current.value),
      describeRef.current(pending.value),
    );
    show(pending, changedKeys);
  }, [pending, show]);

  return {
    shown,
    hasPending: pending !== null,
    highlightedKeys,
    isShowing,
    getLatest,
    showLocal,
    receive,
    applyPending,
  };
}
