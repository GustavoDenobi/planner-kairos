import { useCallback, useEffect, useRef, useState } from 'react';
import { useToolPreferences } from '../preferences';
import { DEFAULT_TUNER_REFERENCE_A4_HZ } from '../tuner/tuner-reference-a4';
import { PianoEngine } from './piano-engine';
import { pianoKeyFrequency } from './piano-keys';

/** O que o toque em andamento faz: começou a nota ou vai soltar uma já presa pelo pedal. */
type Press = 'started' | 'releasing';

/**
 * Sem pedal, a nota soa enquanto a tecla está apertada. Com pedal, cada toque liga ou
 * desliga a nota; desligar o pedal solta todas as que não estão sob o dedo.
 */
export function usePiano({ userId }: { userId: string | null }) {
  const toolPreferences = useToolPreferences();
  const engineRef = useRef<PianoEngine | null>(null);
  const soundingRef = useRef(new Set<number>());
  const pressesRef = useRef(new Map<number, Press>());
  const pedalRef = useRef(false);
  const [sounding, setSounding] = useState<ReadonlySet<number>>(() => new Set());
  const [pedal, setPedal] = useState(false);

  useEffect(() => {
    const notes = soundingRef.current;
    const presses = pressesRef.current;
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
      notes.clear();
      presses.clear();
    };
  }, []);

  const stop = useCallback((midi: number) => {
    engineRef.current?.stop(midi);
    soundingRef.current.delete(midi);
    setSounding(new Set(soundingRef.current));
  }, []);

  const press = useCallback(
    (midi: number) => {
      if (pressesRef.current.has(midi)) {
        return;
      }
      if (soundingRef.current.has(midi)) {
        pressesRef.current.set(midi, 'releasing');
        return;
      }
      // Lido a cada nota: acompanha a referência do Lá trocada no afinador ao lado.
      const reference = userId
        ? toolPreferences.loadTuner(userId).tunerReferenceA4Hz
        : DEFAULT_TUNER_REFERENCE_A4_HZ;
      engineRef.current ??= new PianoEngine();
      engineRef.current.start(midi, pianoKeyFrequency(midi, reference));
      pressesRef.current.set(midi, 'started');
      soundingRef.current.add(midi);
      setSounding(new Set(soundingRef.current));
    },
    [toolPreferences, userId],
  );

  const release = useCallback(
    (midi: number) => {
      const current = pressesRef.current.get(midi);
      if (!current) {
        return;
      }
      pressesRef.current.delete(midi);
      if (current === 'releasing' || !pedalRef.current) {
        stop(midi);
      }
    },
    [stop],
  );

  /** O toque virou rolagem do teclado: desfaz o que ele começou. */
  const cancel = useCallback(
    (midi: number) => {
      const current = pressesRef.current.get(midi);
      if (!current) {
        return;
      }
      pressesRef.current.delete(midi);
      if (current === 'started' || !pedalRef.current) {
        stop(midi);
      }
    },
    [stop],
  );

  const togglePedal = useCallback(() => {
    const next = !pedalRef.current;
    pedalRef.current = next;
    setPedal(next);
    if (!next) {
      for (const midi of [...soundingRef.current]) {
        if (!pressesRef.current.has(midi)) {
          stop(midi);
        }
      }
    }
  }, [stop]);

  return { sounding, pedal, togglePedal, press, release, cancel };
}
