// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolPreferencesContext, type ToolPreferencesStore } from '../preferences';
import { DEFAULT_TUNER_REFERENCE_A4_HZ } from '../tuner/tuner-reference-a4';
import { useMetronome } from './useMetronome';

const store = {
  loadMetronome: vi.fn(() => ({ metronomeBpm: 92, metronomeBeatsPerMeasure: 3 })),
  saveMetronome: vi.fn(),
  loadTuner: vi.fn(() => ({
    tunerTransposeSemitones: 0,
    tunerTransposePartId: null,
    tunerReferenceA4Hz: DEFAULT_TUNER_REFERENCE_A4_HZ,
  })),
  saveTuner: vi.fn(),
} satisfies ToolPreferencesStore;

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToolPreferencesContext.Provider value={store}>{children}</ToolPreferencesContext.Provider>
);

beforeEach(() => {
  vi.useFakeTimers();
  store.saveMetronome.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useMetronome', () => {
  it('carrega e salva os ajustes no armazenamento do app', () => {
    const { result } = renderHook(() => useMetronome({ userId: 'u1' }), { wrapper });
    expect(result.current.bpm).toBe(92);
    expect(result.current.beatsPerMeasure).toBe(3);

    act(() => result.current.setBpm(999));
    act(() => vi.runAllTimers());
    expect(store.saveMetronome).toHaveBeenCalledWith('u1', { metronomeBpm: result.current.maxBpm });
  });

  it('sem usuário não grava nada', () => {
    const { result } = renderHook(() => useMetronome({ userId: null }), { wrapper });
    act(() => result.current.setBpm(80));
    act(() => vi.runAllTimers());
    expect(store.saveMetronome).not.toHaveBeenCalled();
  });
});
