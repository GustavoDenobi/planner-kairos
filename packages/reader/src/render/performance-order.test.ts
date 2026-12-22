import { describe, expect, it } from 'vitest';
import type { SystemMeasures } from './measure-map';
import {
  paperOrder,
  performanceOrder,
  stepsOf,
  type MeasureJump,
  type MeasurePosition,
} from './performance-order';

const system = (count: number, toc = false): SystemMeasures => ({
  first: 1,
  count,
  starts: [],
  tocEntries: toc ? [{ id: 'x', targetPageNumber: 1 } as never] : [],
  measures: Array.from({ length: count }, (_, i) => ({
    number: i + 1,
    span: 1,
    beats: null,
    bpm: null,
  })),
});

// Página 1: duas linhas de 4 compassos (compassos 1–8 no papel).
const map = new Map([[1, [system(4), system(4)]]]);
const paper = paperOrder(map);
const m = (n: number): MeasurePosition => ({
  pageNumber: 1,
  index: n <= 4 ? 0 : 1,
  measure: (n - 1) % 4,
});
const order = (jumps: MeasureJump[], at = 0) =>
  performanceOrder(paper, jumps, at).map((step) => step.paper + 1);

describe('performanceOrder', () => {
  it('segue o papel sem saltos', () => {
    expect(order([])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('ritornello volta uma vez', () => {
    expect(order([{ from: m(4), pass: 1, to: m(1) }])).toEqual([1, 2, 3, 4, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('casas: 1ª casa no 3–4, 2ª no 5', () => {
    const jumps = [
      { from: m(4), pass: 1, to: m(1) },
      { from: m(2), pass: 2, to: m(5) },
    ];
    expect(order(jumps)).toEqual([1, 2, 3, 4, 1, 2, 5, 6, 7, 8]);
  });

  it('D.C. al Fine termina no Fine', () => {
    const jumps: MeasureJump[] = [
      { from: m(8), pass: 1, to: m(1) },
      { from: m(3), pass: 2, to: 'end' },
    ];
    expect(order(jumps)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3]);
  });

  it('para na peça seguinte e acha as passadas de um compasso', () => {
    const withToc = paperOrder(new Map([[1, [system(2), system(2, true)]]]));
    expect(performanceOrder(withToc, [], 0).map((s) => s.paper)).toEqual([0, 1]);
    expect(performanceOrder(withToc, [], 3).map((s) => s.paper)).toEqual([2, 3]);
    const steps = performanceOrder(paper, [{ from: m(4), pass: 1, to: m(1) }], 0);
    expect(stepsOf(steps, 1)).toEqual([1, 5]);
    expect(steps[5].pass).toBe(2);
  });
});
