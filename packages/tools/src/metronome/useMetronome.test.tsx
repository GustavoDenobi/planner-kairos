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

  it('o andamento da partitura vale só enquanto toca e não é gravado', () => {
    const { result } = renderHook(() => useMetronome({ userId: 'u1' }), { wrapper });
    act(() => result.current.setPlaybackTempo({ bpm: 60, beatsPerMeasure: 4 }));
    expect(result.current.bpm).toBe(60);
    expect(result.current.beatsPerMeasure).toBe(4);

    act(() => result.current.stop());
    act(() => vi.runAllTimers());
    expect(result.current.bpm).toBe(92);
    expect(result.current.beatsPerMeasure).toBe(3);
    expect(store.saveMetronome).not.toHaveBeenCalled();
  });

  it('mudar o andamento à mão durante a partitura vale e é gravado', () => {
    const { result } = renderHook(() => useMetronome({ userId: 'u1' }), { wrapper });
    act(() => result.current.setPlaybackTempo({ bpm: 60 }));
    act(() => result.current.setBpm(70));
    act(() => vi.runAllTimers());
    expect(result.current.bpm).toBe(70);
    expect(store.saveMetronome).toHaveBeenCalledWith('u1', { metronomeBpm: 70 });
  });
});
