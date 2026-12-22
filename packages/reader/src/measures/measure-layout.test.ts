import { describe, expect, it } from 'vitest';
import {
  EMPTY_MEASURE_LAYOUT,
  toMeasureLayout,
  withMeasureChange,
  withPageBoundaries,
  withSystemBars,
  type MeasureLayout,
} from './measure-layout';

const at = (pageNumber: number) => ({ pageNumber, index: 0, measure: 0 });
const layout: MeasureLayout = {
  systems: { 1: [[1000, 9000, 1500, 8500, 0, 10000, 1000, 9000, 5000]] },
  boundaries: { 1: [0, 1] },
  bars: { '1:0': [0.5], '11:0': [0.4] },
  measures: { '1:0:0': { bpm: 90 }, '11:0:0': { beats: 3 } },
  jumps: [
    { from: at(1), pass: 1, to: at(2) },
    { from: at(2), pass: 1, to: at(1) },
    { from: at(2), pass: 2, to: 'end' },
  ],
};

describe('ajustes de compassos', () => {
  it('completa o que faltar no que foi guardado', () => {
    expect(toMeasureLayout(null)).toEqual(EMPTY_MEASURE_LAYOUT);
    expect(toMeasureLayout({ bars: { '1:0': [0.5] } })).toEqual({
      ...EMPTY_MEASURE_LAYOUT,
      bars: { '1:0': [0.5] },
    });
  });

  it('mudar as divisões derruba só o que é daquela página', () => {
    const next = withPageBoundaries(layout, 1, [0, 0.5, 1]);
    expect(next.boundaries).toEqual({ 1: [0, 0.5, 1] });
    expect(next.bars).toEqual({ '11:0': [0.4] });
    expect(next.measures).toEqual({ '11:0:0': { beats: 3 } });
    expect(next.jumps).toEqual([{ from: at(2), pass: 2, to: 'end' }]);
    expect(withPageBoundaries(layout, 1, null).boundaries).toEqual({});
  });

  it('guarda as barras em ordem e volta à detecção com null', () => {
    const next = withSystemBars(layout, 2, 1, [0.7, 0.2]);
    expect(next.bars['2:1']).toEqual([0.2, 0.7]);
    expect(withSystemBars(next, 2, 1, null).bars).toEqual(layout.bars);
  });

  it('tira a marca do compasso quando nada fica definido', () => {
    expect(withMeasureChange(layout, 1, 0, 0, { bpm: undefined }).measures).toEqual({
      '11:0:0': { beats: 3 },
    });
    expect(withMeasureChange(layout, 1, 0, 0, null).measures['1:0:0']).toBeUndefined();
    expect(withMeasureChange(layout, 1, 0, 0, { pickup: false }).measures['1:0:0']).toEqual({
      pickup: false,
    });
  });
});
