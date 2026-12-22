import type { MeasureChange, MeasureJump } from '../render';
import type { PackedSystem } from './system-map';

/** Os compassos de uma partitura: o que o processamento achou e o que foi ajustado à mão. */
export type MeasureLayout = {
  /**
   * Sistemas achados em cada página, compactados (ver `packSystems`). Página
   * sem sistema tem lista vazia; `null` é página que o usuário mandou ignorar;
   * página fora daqui ainda não foi processada.
   */
  systems: Record<string, PackedSystem[] | null>;
  /** Divisões dos sistemas, por página. */
  boundaries: Record<string, number[]>;
  /**
   * Barras de compasso, em "página:sistema" (fração da largura, sem a barra
   * que fecha a linha). Sem ajuste, vale a detecção.
   */
  bars: Record<string, number[]>;
  /** Mudanças de tempos, andamento e afins, em "página:sistema:compasso". */
  measures: Record<string, MeasureChange>;
  /** Saltos (voltas, casas, D.C., Coda…): ordem de execução. */
  jumps: MeasureJump[];
};

export const EMPTY_MEASURE_LAYOUT: MeasureLayout = {
  systems: {},
  boundaries: {},
  bars: {},
  measures: {},
  jumps: [],
};

/** Completa o que veio do armazenamento; o que faltar fica vazio. */
export function toMeasureLayout(stored: Partial<MeasureLayout> | null | undefined): MeasureLayout {
  return {
    systems: stored?.systems ?? {},
    boundaries: stored?.boundaries ?? {},
    bars: stored?.bars ?? {},
    measures: stored?.measures ?? {},
    jumps: stored?.jumps ?? [],
  };
}

/**
 * Divisões da página (null: volta à detecção). Os índices dos sistemas mudam,
 * então barras, mudanças e saltos desta página caem.
 */
export function withPageBoundaries(
  layout: MeasureLayout,
  page: number,
  values: number[] | null,
): MeasureLayout {
  const boundaries = { ...layout.boundaries };
  if (values) boundaries[page] = values;
  else delete boundaries[page];
  const otherPage = ([key]: [string, unknown]) => !key.startsWith(`${page}:`);
  return {
    systems: layout.systems,
    boundaries,
    bars: Object.fromEntries(Object.entries(layout.bars).filter(otherPage)),
    measures: Object.fromEntries(Object.entries(layout.measures).filter(otherPage)),
    jumps: layout.jumps.filter(
      (jump) =>
        jump.from.pageNumber !== page && (jump.to === 'end' || jump.to.pageNumber !== page),
    ),
  };
}

/** Barras de um sistema (null: volta à detecção). */
export function withSystemBars(
  layout: MeasureLayout,
  page: number,
  index: number,
  values: number[] | null,
): MeasureLayout {
  const bars = { ...layout.bars };
  if (values) bars[`${page}:${index}`] = [...values].sort((a, b) => a - b);
  else delete bars[`${page}:${index}`];
  return { ...layout, bars };
}

/** O que muda num compasso; sem nada definido, a marca sai. */
export function withMeasureChange(
  layout: MeasureLayout,
  page: number,
  index: number,
  measure: number,
  change: MeasureChange | null,
): MeasureLayout {
  const measures = { ...layout.measures };
  const key = `${page}:${index}:${measure}`;
  if (change && Object.values(change).some((value) => value !== undefined)) {
    measures[key] = change;
  } else {
    delete measures[key];
  }
  return { ...layout, measures };
}
