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

  it('voltar à detecção derruba só o que é daquela página', () => {
    const next = withPageBoundaries(layout, 1, null);
    expect(next.boundaries).toEqual({});
    expect(next.bars).toEqual({ '11:0': [0.4] });
    expect(next.measures).toEqual({ '11:0:0': { beats: 3 } });
    expect(next.jumps).toEqual([{ from: at(2), pass: 2, to: 'end' }]);
  });

  describe('ao mudar as divisões', () => {
    const line = (index: number) => ({ pageNumber: 1, index, measure: 1 });
    const three: MeasureLayout = {
      ...EMPTY_MEASURE_LAYOUT,
      boundaries: { 1: [0, 0.3, 0.6, 0.9] },
      bars: { '1:0': [0.5], '1:1': [0.2, 0.4], '1:2': [0.7] },
      measures: { '1:1:1': { bpm: 90 }, '1:2:1': { beats: 3 } },
      jumps: [{ from: line(2), pass: 1, to: line(1) }],
    };

    it('mover uma divisão mantém barras, mudanças e saltos', () => {
      const values = [0, 0.35, 0.6, 0.9];
      expect(withPageBoundaries(three, 1, values)).toEqual({ ...three, boundaries: { 1: values } });
    });

    it('dividir uma linha empurra os ajustes das de baixo', () => {
      const next = withPageBoundaries(three, 1, [0, 0.3, 0.45, 0.6, 0.9]);
      expect(next.bars).toEqual({ '1:0': [0.5], '1:1': [0.2, 0.4], '1:3': [0.7] });
      expect(next.measures).toEqual({ '1:1:1': { bpm: 90 }, '1:3:1': { beats: 3 } });
      expect(next.jumps).toEqual([{ from: line(3), pass: 1, to: line(1) }]);
    });

    it('juntar linhas fica com os ajustes da que tem mais compassos', () => {
      const next = withPageBoundaries(three, 1, [0, 0.6, 0.9]);
      expect(next.bars).toEqual({ '1:0': [0.2, 0.4], '1:1': [0.7] });
      expect(next.jumps).toEqual([{ from: line(1), pass: 1, to: line(0) }]);
    });

    it('tirar a primeira linha leva só os ajustes dela', () => {
      const next = withPageBoundaries(three, 1, [0.3, 0.6, 0.9]);
      expect(next.bars).toEqual({ '1:0': [0.2, 0.4], '1:1': [0.7] });
    });

    it('linha igual à detecção é detectada de novo', () => {
      const bands = [[0.5], [0.3], [0.7]].map((bars, index) => ({
        top: index * 0.3,
        bottom: (index + 1) * 0.3,
        staffTop: index * 0.3,
        staffBottom: (index + 1) * 0.3,
        bars,
      }));
      const next = withPageBoundaries(three, 1, [0, 0.35, 0.6, 0.9], bands);
      // A 1 foi ajustada e a 2 tem marcas; a 0 veio da detecção.
      expect(next.bars).toEqual({ '1:1': [0.2, 0.4], '1:2': [0.7] });
    });
  });

  it('guarda as barras em ordem e volta à detecção com null', () => {
    const next = withSystemBars(layout, 2, 1, [0.7, 0.2]);
    expect(next.bars['2:1']).toEqual([0.2, 0.7]);
    expect(withSystemBars(next, 2, 1, null).bars).toEqual(layout.bars);
  });

  describe('ao criar ou tirar uma barra', () => {
    const on = (measure: number) => ({ pageNumber: 1, index: 0, measure });
    const line: MeasureLayout = {
      ...EMPTY_MEASURE_LAYOUT,
      bars: { '1:0': [0.25, 0.5, 0.75] },
      measures: { '1:0:1': { beats: 3, bpm: 80 }, '1:0:2': { bpm: 120 }, '1:1:2': { beats: 2 } },
      jumps: [{ from: on(2), pass: 1, to: on(1) }],
    };

    it('barra nova empurra as marcas e os saltos seguintes', () => {
      const next = withSystemBars(line, 1, 0, [0.1, 0.25, 0.5, 0.75]);
      expect(next.measures).toEqual({
        '1:0:2': { beats: 3, bpm: 80 },
        '1:0:3': { bpm: 120 },
        '1:1:2': { beats: 2 },
      });
      expect(next.jumps).toEqual([{ from: on(3), pass: 1, to: on(2) }]);
    });

    it('dividir o compasso do salto deixa a saída no fim e a chegada no começo', () => {
      const from = withSystemBars(line, 1, 0, [0.25, 0.5, 0.6, 0.75]);
      expect(from.measures['1:0:2']).toEqual({ bpm: 120 });
      expect(from.jumps).toEqual([{ from: on(3), pass: 1, to: on(1) }]);
      const to = withSystemBars(line, 1, 0, [0.25, 0.3, 0.5, 0.75]);
      expect(to.jumps).toEqual([{ from: on(3), pass: 1, to: on(1) }]);
    });

    it('tirar uma barra junta as marcas, e vale o que os seguintes herdam', () => {
      const jumps = [...line.jumps, { from: on(1), pass: 1, to: on(0) }];
      const next = withSystemBars({ ...line, jumps }, 1, 0, [0.25, 0.75]);
      expect(next.measures).toEqual({ '1:0:1': { beats: 3, bpm: 120 }, '1:1:2': { beats: 2 } });
      expect(next.jumps).toEqual([{ from: on(1), pass: 1, to: on(1) }]);
    });

    it('arrastar uma barra não mexe nas marcas', () => {
      const next = withSystemBars(line, 1, 0, [0.3, 0.5, 0.75]);
      expect(next).toEqual({ ...line, bars: { '1:0': [0.3, 0.5, 0.75] } });
    });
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
