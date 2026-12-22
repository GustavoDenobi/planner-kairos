// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_MEASURE_LAYOUT, withMeasureChange, type MeasureLayout } from './measure-layout';
import { useAutoSavedMeasureLayout, type SaveMeasureLayout } from './useAutoSavedMeasureLayout';

const beats = (value: number) => (layout: MeasureLayout) =>
  withMeasureChange(layout, 1, 0, 0, { beats: value });
const onError = vi.fn();

function open(save: SaveMeasureLayout, initial = EMPTY_MEASURE_LAYOUT) {
  return renderHook(
    (props: { initial: MeasureLayout; save: SaveMeasureLayout }) =>
      useAutoSavedMeasureLayout({ ...props, delayMs: 1000, onError }),
    { initialProps: { initial, save } },
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  onError.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useAutoSavedMeasureLayout', () => {
  it('junta mudanças seguidas numa gravação só, depois da pausa', async () => {
    const save = vi.fn<SaveMeasureLayout>(async () => null);
    const { result } = open(save);
    act(() => result.current.update(beats(3)));
    await act(() => vi.advanceTimersByTimeAsync(900));
    act(() => result.current.update(beats(4)));
    expect(result.current.saveStatus).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(900));
    expect(save).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(EMPTY_MEASURE_LAYOUT, beats(4)(EMPTY_MEASURE_LAYOUT));
    expect(result.current.saveStatus).toBe('saved');
  });

  it('grava já ao fechar', () => {
    const save = vi.fn<SaveMeasureLayout>(async () => null);
    const { result, unmount } = open(save);
    act(() => result.current.update(beats(3)));
    unmount();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('ao abrir outra partitura, grava na anterior e mostra a nova', () => {
    const first = vi.fn<SaveMeasureLayout>(async () => null);
    const second = vi.fn<SaveMeasureLayout>(async () => null);
    const { result, rerender } = open(first);
    act(() => result.current.update(beats(3)));
    const other = beats(7)(EMPTY_MEASURE_LAYOUT);
    rerender({ initial: other, save: second });
    expect(first).toHaveBeenCalledWith(EMPTY_MEASURE_LAYOUT, beats(3)(EMPTY_MEASURE_LAYOUT));
    expect(second).not.toHaveBeenCalled();
    expect(result.current.layout).toBe(other);
  });

  it('o que não gravou vai junto na próxima vez', async () => {
    const save = vi
      .fn<SaveMeasureLayout>(async () => null)
      .mockResolvedValueOnce({ message: 'falhou', restored: null });
    const { result } = open(save);
    act(() => result.current.update(beats(3)));
    await act(async () => void (await result.current.flush()));
    expect(onError).toHaveBeenCalledWith('falhou');
    expect(result.current.saveStatus).toBe('error');
    act(() => result.current.update(beats(4)));
    await act(async () => void (await result.current.flush()));
    expect(save).toHaveBeenLastCalledWith(
      EMPTY_MEASURE_LAYOUT,
      beats(4)(EMPTY_MEASURE_LAYOUT),
    );
  });

  it('sem permissão, a tela volta ao que estava gravado', async () => {
    const { result } = open(async () => ({ message: 'não', restored: EMPTY_MEASURE_LAYOUT }));
    act(() => result.current.update(beats(3)));
    await act(async () => void (await result.current.flush()));
    expect(result.current.layout).toBe(EMPTY_MEASURE_LAYOUT);
  });
});
