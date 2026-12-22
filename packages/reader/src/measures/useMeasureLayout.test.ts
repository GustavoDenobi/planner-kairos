// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { useCallback, useState } from 'react';
import { expect, it, vi } from 'vitest';
import { bandsWithBoundaries } from '../render/system-bands';
import { EMPTY_MEASURE_LAYOUT, type MeasureLayout } from './measure-layout';
import { useMeasureLayout } from './useMeasureLayout';

// O pdf.js não carrega no jsdom, e aqui nada abre um PDF.
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));

const detected = [0, 0.5].map((top) => ({
  top,
  bottom: top + 0.5,
  staffTop: top + 0.1,
  staffBottom: top + 0.4,
  bars: [0.5],
}));

it('mover uma linha não desfaz os compassos já ajustados', () => {
  const { result } = renderHook(() => {
    const [layout, setLayout] = useState<MeasureLayout>(EMPTY_MEASURE_LAYOUT);
    const update = useCallback(
      (change: (current: MeasureLayout) => MeasureLayout) => setLayout(change),
      [],
    );
    const flush = useCallback(async () => null, []);
    const controller = useMeasureLayout({ layout, update, flush, saveStatus: 'idle' });
    return { layout, edit: controller.editWith((_, manual) => bandsWithBoundaries(detected, manual)) };
  });

  act(() => result.current.edit.setBars(1, 1, [0.3, 0.6]));
  act(() => result.current.edit.setMeasureChange(1, 1, 2, { bpm: 90 }));
  act(() => result.current.edit.setPageBoundaries(1, [0, 0.45, 1]));

  expect(result.current.layout.boundaries).toEqual({ 1: [0, 0.45, 1] });
  expect(result.current.layout.bars).toEqual({ '1:0': [0.5], '1:1': [0.3, 0.6] });
  expect(result.current.layout.measures).toEqual({ '1:1:2': { bpm: 90 } });
});
