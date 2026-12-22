import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnnotationSaveStatus } from '../annotations';
import type { MeasureLayout } from './measure-layout';
import type { MeasureLayoutSaveFailure, MeasureLayoutStore } from './useMeasureLayout';

/** Grava a mudança de `previous` para `next`; null quando deu certo. Não lança erro. */
export type SaveMeasureLayout = (
  previous: MeasureLayout,
  next: MeasureLayout,
) => Promise<MeasureLayoutSaveFailure | null>;

type Options = {
  /** O que está gravado; muda quando outra partitura abre. */
  initial: MeasureLayout;
  /** Sem isto, as mudanças ficam só na tela. */
  save: SaveMeasureLayout | undefined;
  /** Espera depois da última mudança antes de gravar. */
  delayMs: number;
  onError: (message: string) => void;
};

type Pending = {
  /** O que estava gravado antes da primeira mudança que falta gravar. */
  from: MeasureLayout;
  save: SaveMeasureLayout;
};

const SAVED_INDICATOR_MS = 2000;

/**
 * Os compassos na tela, gravados sozinhos depois de uma pausa, como as
 * anotações. `flush` grava já; isso também acontece ao esconder o app, ao
 * fechar a partitura e ao abrir outra.
 */
export function useAutoSavedMeasureLayout({
  initial,
  save,
  delayMs,
  onError,
}: Options): MeasureLayoutStore {
  const [layout, setLayout] = useState(initial);
  const [saveStatus, setSaveStatus] = useState<AnnotationSaveStatus>('idle');
  // Duas mudanças no mesmo toque partem uma da outra, sem esperar a tela.
  const latest = useRef(initial);
  const pending = useRef<Pending | null>(null);
  const timer = useRef<number | null>(null);
  /** Qual partitura está aberta: a resposta de uma anterior não mexe na tela. */
  const source = useRef(initial);
  const options = useRef({ save, delayMs, onError });
  options.current = { save, delayMs, onError };

  const flush = useCallback(async (): Promise<MeasureLayoutSaveFailure | null> => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const sending = pending.current;
    if (!sending) return null;
    pending.current = null;
    const sentFrom = source.current;
    setSaveStatus('saving');
    const failure = await sending.save(sending.from, latest.current);
    if (failure) options.current.onError(failure.message);
    if (source.current !== sentFrom) return failure;
    if (!failure) {
      setSaveStatus((current) => (current === 'saving' ? 'saved' : current));
      return null;
    }
    setSaveStatus('error');
    if (failure.restored) {
      pending.current = null;
      latest.current = failure.restored;
      setLayout(failure.restored);
    } else {
      // Continua faltando: vai junto na próxima gravação.
      pending.current = { from: sending.from, save: sending.save };
    }
    return failure;
  }, []);

  useEffect(() => {
    if (source.current === initial) return;
    void flush();
    source.current = initial;
    latest.current = initial;
    pending.current = null;
    setLayout(initial);
    setSaveStatus('idle');
  }, [flush, initial]);

  useEffect(() => {
    if (saveStatus !== 'saved') return;
    const id = window.setTimeout(() => setSaveStatus('idle'), SAVED_INDICATOR_MS);
    return () => window.clearTimeout(id);
  }, [saveStatus]);

  useEffect(() => {
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', flushWhenHidden);
    const flushNow = () => void flush();
    window.addEventListener('pagehide', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', flushWhenHidden);
      window.removeEventListener('pagehide', flushNow);
      flushNow();
    };
  }, [flush]);

  const update = useCallback(
    (change: (current: MeasureLayout) => MeasureLayout) => {
      const previous = latest.current;
      const next = change(previous);
      if (next === previous) return;
      latest.current = next;
      setLayout(next);
      const { save: saveNow, delayMs: delay } = options.current;
      if (!saveNow) return;
      pending.current ??= { from: previous, save: saveNow };
      setSaveStatus('pending');
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), delay);
    },
    [flush],
  );

  return { layout, update, flush, saveStatus };
}
