import { describe, expect, it } from 'vitest';
import { paperOrder } from '../render/performance-order';
import { excerptMeasures, measureMapOf, measureRangePages, measureSections } from './excerpt';
import { EMPTY_MEASURE_LAYOUT, type MeasureLayout } from './measure-layout';
import { packSystems } from './system-map';

/** Linha com 4 compassos (barra no fim da linha não conta). */
const line = (top: number) => ({
  top,
  bottom: top + 0.2,
  staffTop: top + 0.05,
  staffBottom: top + 0.15,
  staffLeft: 0.1,
  staffRight: 0.9,
  bars: [0.3, 0.5, 0.7],
});
const layout = (patch: Partial<MeasureLayout> = {}): MeasureLayout => ({
  ...EMPTY_MEASURE_LAYOUT,
  systems: {
    '1': null,
    '2': packSystems([line(0.1), line(0.4)]),
    '3': packSystems([line(0.1), line(0.4)]),
  },
  ...patch,
});
const toc = [
  { id: 'a', label: 'Lição A', targetPageNumber: 2, targetY: 0.1 },
  { id: 'b', label: 'Lição B', targetPageNumber: 3, targetY: 0.4 },
];

describe('measureSections', () => {
  it('conta de novo em cada item do Sumário', () => {
    const sections = measureSections(layout(), toc);
    expect(sections.map(({ label, first, last }) => [label, first, last])).toEqual([
      ['Lição A', 1, 12],
      ['Lição B', 1, 4],
    ]);
  });

  it('sem Sumário, é a partitura toda', () => {
    const sections = measureSections(layout(), []);
    expect(sections.map(({ tocEntryId, first, last }) => [tocEntryId, first, last])).toEqual([
      [null, 1, 16],
    ]);
  });

  it('sem páginas processadas, não há o que escolher', () => {
    expect(measureSections(EMPTY_MEASURE_LAYOUT, toc)).toEqual([]);
    expect(measureSections(EMPTY_MEASURE_LAYOUT, [])).toEqual([]);
  });
});

describe('measureRangePages', () => {
  const [lesson] = measureSections(layout(), toc);

  it('acha as páginas do intervalo', () => {
    expect(measureRangePages(lesson!, 3, 6)).toEqual({ startPage: 2, endPage: 2 });
    expect(measureRangePages(lesson!, 7, 10)).toEqual({ startPage: 2, endPage: 3 });
    expect(measureRangePages(lesson!, 9, null)).toEqual({ startPage: 3, endPage: 3 });
  });

  it('recusa o que não existe no item', () => {
    expect(measureRangePages(lesson!, 0, 4)).toBeNull();
    expect(measureRangePages(lesson!, 5, 13)).toBeNull();
    expect(measureRangePages(lesson!, 6, 5)).toBeNull();
    expect(measureRangePages(lesson!, 13, null)).toBeNull();
  });
});

describe('excerptMeasures', () => {
  const find = (
    source: MeasureLayout,
    excerpt: { tocEntryId: string | null; start: number; end: number | null },
  ) => {
    const map = measureMapOf(source, toc);
    return excerptMeasures(map, paperOrder(map), excerpt).map(
      ({ pageNumber, index, measure }) => `${pageNumber}:${index}:${measure}`,
    );
  };

  it('devolve os compassos do trecho, no item certo', () => {
    expect(find(layout(), { tocEntryId: 'a', start: 4, end: 6 })).toEqual([
      '2:0:3',
      '2:1:0',
      '2:1:1',
    ]);
    expect(find(layout(), { tocEntryId: 'b', start: 3, end: null })).toEqual(['3:1:2', '3:1:3']);
  });

  it('segue a numeração quando uma linha perde uma barra', () => {
    const adjusted = layout({ bars: { '2:0': [0.3, 0.5] } });
    expect(find(adjusted, { tocEntryId: 'a', start: 4, end: 4 })).toEqual(['2:1:0']);
  });

  it('fica vazio se o item ou os compassos sumiram', () => {
    expect(find(layout(), { tocEntryId: 'x', start: 1, end: 2 })).toEqual([]);
    expect(find(EMPTY_MEASURE_LAYOUT, { tocEntryId: 'a', start: 1, end: 2 })).toEqual([]);
  });
});
