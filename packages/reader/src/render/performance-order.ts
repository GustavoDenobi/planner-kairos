import type { MeasureInfo, SystemMeasures } from './measure-map';

/** Um compasso no papel: página, sistema e posição no sistema. */
export type MeasurePosition = { pageNumber: number; index: number; measure: number };

/**
 * Salto: ao terminar o compasso `from` pela `pass`-ª vez, a execução vai para
 * `to` (ou acaba, com "end"). Ritornello, casas, D.C., D.S., Coda e Fine são
 * todos saltos assim.
 */
export type MeasureJump = {
  from: MeasurePosition;
  pass: number;
  to: MeasurePosition | 'end';
};

/** Um compasso na ordem do papel. */
export type PaperMeasure = MeasurePosition & {
  info: MeasureInfo | undefined;
  /** O sistema dele começa uma peça (item do Sumário) e este é o 1º compasso. */
  startsItem: boolean;
};

/** Um passo da execução: qual compasso do papel e em que passada por ele. */
export type PerformanceStep = { paper: number; pass: number };

export const measureKey = (position: MeasurePosition) =>
  `${position.pageNumber}:${position.index}:${position.measure}`;

export const samePosition = (a: MeasurePosition, b: MeasurePosition) =>
  a.pageNumber === b.pageNumber && a.index === b.index && a.measure === b.measure;

/** Todos os compassos, na ordem em que estão impressos. */
export function paperOrder(map: Map<number, SystemMeasures[]>): PaperMeasure[] {
  const result: PaperMeasure[] = [];
  const pages = [...map.keys()].sort((a, b) => a - b);
  for (const pageNumber of pages) {
    map.get(pageNumber)!.forEach((system, index) => {
      for (let measure = 0; measure < Math.max(1, system.count); measure += 1) {
        result.push({
          pageNumber,
          index,
          measure,
          info: system.measures[measure],
          startsItem: measure === 0 && system.tocEntries.length > 0,
        });
      }
    });
  }
  return result;
}

/** Limites (início incluso, fim excluso) da peça que contém o compasso. */
export function pieceRange(paper: readonly PaperMeasure[], at: number): [number, number] {
  let start = Math.max(0, Math.min(at, paper.length - 1));
  while (start > 0 && !paper[start].startsItem) start -= 1;
  let end = start + 1;
  while (end < paper.length && !paper[end].startsItem) end += 1;
  return [start, end];
}

/** Para não girar para sempre com saltos mal configurados. */
const MAX_STEPS = 5000;

/**
 * A ordem de execução da peça que contém `at`: do primeiro compasso dela,
 * seguindo o papel e aplicando os saltos conforme a passada, até o fim da
 * peça ou um salto para "end".
 */
export function performanceOrder(
  paper: readonly PaperMeasure[],
  jumps: readonly MeasureJump[],
  at: number,
): PerformanceStep[] {
  if (paper.length === 0) return [];
  const [start, end] = pieceRange(paper, at);
  const indexOf = new Map(paper.map((measure, index) => [measureKey(measure), index]));
  const jumpsFrom = new Map<string, MeasureJump[]>();
  for (const jump of jumps) {
    const key = measureKey(jump.from);
    jumpsFrom.set(key, [...(jumpsFrom.get(key) ?? []), jump]);
  }
  const visits = new Map<number, number>();
  const steps: PerformanceStep[] = [];
  let current = start;
  while (current >= 0 && current < end && steps.length < MAX_STEPS) {
    const pass = (visits.get(current) ?? 0) + 1;
    visits.set(current, pass);
    steps.push({ paper: current, pass });
    const jump = jumpsFrom.get(measureKey(paper[current]))?.find((item) => item.pass === pass);
    if (!jump) {
      current += 1;
      continue;
    }
    if (jump.to === 'end') break;
    const target = indexOf.get(measureKey(jump.to));
    if (target === undefined) {
      current += 1;
      continue;
    }
    current = target;
  }
  return steps;
}

/** Os passos da execução em que o compasso `paper` toca (uma entrada por passada). */
export function stepsOf(steps: readonly PerformanceStep[], paper: number): number[] {
  const result: number[] = [];
  steps.forEach((step, index) => {
    if (step.paper === paper) result.push(index);
  });
  return result;
}
