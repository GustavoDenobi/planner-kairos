import { describe, expect, it } from 'vitest';
import { EMPTY_MEASURE_LAYOUT, type MeasureLayout } from './measure-layout';
import { packSystems, unpackSystems, withProcessedPages } from './system-map';

const at = (pageNumber: number) => ({ pageNumber, index: 0, measure: 0 });
const band = {
  top: 0.1,
  bottom: 0.3,
  staffTop: 0.15,
  staffBottom: 0.25,
  staffLeft: 0.05,
  staffRight: 0.95,
  contentTop: 0.12,
  contentBottom: 0.28,
  bars: [0.4, 0.7],
};

describe('mapa de sistemas', () => {
  it('volta igual do formato gravado', () => {
    const packed = packSystems([band]);
    expect(packed).toEqual([[1000, 3000, 1500, 2500, 500, 9500, 1200, 2800, 4000, 7000]]);
    expect(unpackSystems(packed)).toEqual([band]);
  });

  const adjusted: MeasureLayout = {
    systems: { 1: [[1]], 2: [[2]], 10: [[3]] },
    boundaries: { 1: [0.1, 0.9], 10: [0.1, 0.9] },
    bars: { '1:0': [0.5], '10:0': [0.5] },
    measures: { '1:0:0': { beats: 3 }, '10:0:0': { beats: 4 } },
    jumps: [
      { from: at(10), pass: 1, to: at(1) },
      { from: at(10), pass: 2, to: 'end' },
    ],
  };

  it('o processamento guarda o resultado e mantém os ajustes à mão', () => {
    const next = withProcessedPages(adjusted, new Map([[1, [[9]]]]), new Set());
    expect(next).toEqual({ ...adjusted, systems: { 1: [[9]], 2: [[2]], 10: [[3]] } });
  });

  it('reprocessar uma página tira só os ajustes dela e os saltos ligados a ela', () => {
    const next = withProcessedPages(adjusted, new Map([[1, [[9]]]]), new Set([1]));
    expect(next.boundaries).toEqual({ 10: [0.1, 0.9] });
    expect(next.bars).toEqual({ '10:0': [0.5] });
    expect(next.measures).toEqual({ '10:0:0': { beats: 4 } });
    expect(next.jumps).toEqual([{ from: at(10), pass: 2, to: 'end' }]);
  });

  it('uma página sem sistemas também conta como processada', () => {
    const next = withProcessedPages(EMPTY_MEASURE_LAYOUT, new Map([[1, []]]), new Set());
    expect(next.systems).toEqual({ 1: [] });
  });
});
