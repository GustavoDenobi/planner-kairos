import { describe, expect, it } from 'vitest';
import { EMPTY_MEASURE_LAYOUT, type MeasureLayout } from './measure-layout';
import { mergeMeasureLayouts, sameMeasureLayout, withFrozenPage } from './merge-measure-layout';

const at = (pageNumber: number, measure = 0) => ({ pageNumber, index: 0, measure });
const frozen = (...pages: number[]): MeasureLayout => ({
  systems: {},
  boundaries: Object.fromEntries(pages.map((page) => [page, [0.1, 0.9]])),
  bars: Object.fromEntries(pages.map((page) => [`${page}:0`, [0.5]])),
  measures: {},
  jumps: [],
});
const beats = (layout: MeasureLayout, page: number, value: number): MeasureLayout => ({
  ...layout,
  measures: { ...layout.measures, [`${page}:0:0`]: { beats: value } },
});

const processed = (layout: MeasureLayout, systems: MeasureLayout['systems']): MeasureLayout => ({
  ...layout,
  systems,
});

describe('mergeMeasureLayouts', () => {
  it('processar ao mesmo tempo que outra pessoa não apaga o resultado nem os ajustes dela', () => {
    const theirs = processed(beats(frozen(1), 1, 3), { 1: [[1]], 2: [[2]] });
    const merged = mergeMeasureLayouts(
      EMPTY_MEASURE_LAYOUT,
      processed(EMPTY_MEASURE_LAYOUT, { 1: [[7]], 2: [[7]] }),
      theirs,
    );
    expect(sameMeasureLayout(merged, theirs)).toBe(true);
  });

  it('o reprocessamento de uma página chega sem mexer no ajuste de outra', () => {
    const base = processed(frozen(1), { 1: [[1]], 2: [[2]] });
    const mine = processed(base, { 1: [[1]], 2: [[8]] });
    const merged = mergeMeasureLayouts(base, mine, beats(base, 1, 5));
    expect(merged.systems).toEqual({ 1: [[1]], 2: [[8]] });
    expect(merged.measures).toEqual({ '1:0:0': { beats: 5 } });
  });

  it('página ignorada chega ao outro lado e volta a valer quando processada', () => {
    const base = processed(EMPTY_MEASURE_LAYOUT, { 1: [[1]], 2: [[2]] });
    const ignored = processed(EMPTY_MEASURE_LAYOUT, { 1: null, 2: [[2]] });
    expect(mergeMeasureLayouts(base, ignored, base).systems).toEqual(ignored.systems);
    expect(mergeMeasureLayouts(ignored, base, ignored).systems).toEqual(base.systems);
    expect(sameMeasureLayout(base, ignored)).toBe(false);
  });

  it('um resultado diferente do processamento conta como mudança', () => {
    expect(
      sameMeasureLayout(
        processed(EMPTY_MEASURE_LAYOUT, { 1: [] }),
        processed(EMPTY_MEASURE_LAYOUT, { 1: [[1]] }),
      ),
    ).toBe(false);
  });

  it('junta páginas diferentes mudadas por duas pessoas', () => {
    const base = frozen(1, 2);
    const merged = mergeMeasureLayouts(base, beats(base, 1, 3), beats(base, 2, 4));
    expect(merged.measures).toEqual({ '1:0:0': { beats: 3 }, '2:0:0': { beats: 4 } });
  });

  it('na mesma página vale o que está sendo enviado', () => {
    const base = frozen(1);
    const merged = mergeMeasureLayouts(base, beats(base, 1, 3), beats(base, 1, 4));
    expect(merged.measures).toEqual({ '1:0:0': { beats: 3 } });
  });

  it('sem mudança do outro lado, fica exatamente o de cá, inclusive o que foi desfeito', () => {
    const base = beats(frozen(1, 2), 1, 3);
    const mine = frozen(2);
    expect(sameMeasureLayout(mergeMeasureLayouts(base, mine, base), mine)).toBe(true);
  });

  it('a página 1 não se confunde com a 10', () => {
    const base = frozen(1, 10);
    const merged = mergeMeasureLayouts(base, beats(base, 1, 3), beats(base, 10, 4));
    expect(merged.measures).toEqual({ '1:0:0': { beats: 3 }, '10:0:0': { beats: 4 } });
  });

  it('criar um salto para uma página não apaga o ajuste que outra pessoa fez nela', () => {
    const jump = { from: at(1), pass: 1, to: at(2, 1) };
    const merged = mergeMeasureLayouts(
      EMPTY_MEASURE_LAYOUT,
      { ...frozen(1, 2), jumps: [jump] },
      beats(frozen(2), 2, 5),
    );
    expect(merged.measures).toEqual({ '2:0:0': { beats: 5 } });
    expect(merged.jumps).toEqual([jump]);
  });

  it('tira o salto cujo destino mudou de compassos do outro lado', () => {
    const base = frozen(1, 2);
    const mine = { ...base, jumps: [{ from: at(1), pass: 1, to: at(2, 1) }] };
    const theirs = { ...base, bars: { ...base.bars, '2:0': [0.3, 0.6] } };
    const merged = mergeMeasureLayouts(base, mine, theirs);
    expect(merged.jumps).toEqual([]);
    expect(merged.bars['2:0']).toEqual([0.3, 0.6]);
  });
});

describe('sameMeasureLayout', () => {
  it('ignora a ordem das chaves, que o banco muda', () => {
    const a = { ...frozen(1), measures: { '1:0:0': { beats: 3, bpm: 80 } } };
    const b = { ...frozen(1), measures: { '1:0:0': { bpm: 80, beats: 3 } } };
    expect(sameMeasureLayout(a, b)).toBe(true);
    expect(sameMeasureLayout(a, beats(a, 1, 3))).toBe(false);
  });
});

describe('withFrozenPage', () => {
  const band = { top: 0.1, bottom: 0.4, staffTop: 0.2, staffBottom: 0.3, bars: [0.5] };
  const bands = [band, { ...band, top: 0.4, bottom: 0.8, bars: undefined }];

  it('grava as divisões e as barras detectadas', () => {
    const layout = withFrozenPage(EMPTY_MEASURE_LAYOUT, 3, bands);
    expect(layout.boundaries).toEqual({ 3: [0.1, 0.4, 0.8] });
    expect(layout.bars).toEqual({ '3:0': [0.5], '3:1': [] });
  });

  it('não troca o que já foi ajustado e ignora página sem sistemas', () => {
    const adjusted = { ...EMPTY_MEASURE_LAYOUT, bars: { '3:0': [0.2] } };
    expect(withFrozenPage(adjusted, 3, bands).bars['3:0']).toEqual([0.2]);
    expect(withFrozenPage(adjusted, 3, [])).toBe(adjusted);
  });
});
