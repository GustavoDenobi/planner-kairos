import { createContext, useContext } from 'react';
import type { TunerReferenceA4Hz } from './tuner/tuner-reference-a4';

export type MetronomePreferences = {
  metronomeBpm?: number;
  metronomeBeatsPerMeasure?: number;
};

export type TunerPreferences = {
  tunerTransposeSemitones: number;
  tunerTransposePartId: string | null;
  tunerReferenceA4Hz: TunerReferenceA4Hz;
};

/** Onde cada app guarda os ajustes das ferramentas. Deve ser uma referência estável. */
export type ToolPreferencesStore = {
  loadMetronome: (userId: string) => MetronomePreferences;
  saveMetronome: (userId: string, patch: Partial<MetronomePreferences>) => void;
  loadTuner: (userId: string) => TunerPreferences;
  saveTuner: (userId: string, patch: Partial<TunerPreferences>) => void;
};

export const ToolPreferencesContext = createContext<ToolPreferencesStore | null>(null);

export function useToolPreferences(): ToolPreferencesStore {
  const store = useContext(ToolPreferencesContext);
  if (!store) {
    throw new Error('useToolPreferences must be used within ToolPreferencesContext.Provider');
  }
  return store;
}
