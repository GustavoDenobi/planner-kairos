import type { SystemBand } from '../render';
import type { MeasureLayout } from './measure-layout';

/** Décimos de milésimo da página: menos que um pixel na tela, e números curtos no banco. */
const SCALE = 10_000;

/** Um sistema detectado: 8 medidas e depois as barras, em inteiros. */
export type PackedSystem = number[];

/** O que sai da detecção de uma página, no formato gravado. */
export function packSystems(bands: readonly SystemBand[]): PackedSystem[] {
  return bands.map((band) =>
    [
      band.top,
      band.bottom,
      band.staffTop,
      band.staffBottom,
      band.staffLeft ?? 0,
      band.staffRight ?? 1,
      band.contentTop ?? band.top,
      band.contentBottom ?? band.bottom,
      ...(band.bars ?? []),
    ].map((value) => Math.round(value * SCALE)),
  );
}

export function unpackSystems(systems: readonly PackedSystem[]): SystemBand[] {
  return systems.map((packed) => {
    const [
      top = 0,
      bottom = 0,
      staffTop = 0,
      staffBottom = 0,
      staffLeft,
      staffRight,
      contentTop,
      contentBottom,
      ...bars
    ] = packed.map((value) => value / SCALE);
    return {
      top,
      bottom,
      staffTop,
      staffBottom,
      staffLeft,
      staffRight,
      contentTop,
      contentBottom,
      bars,
    };
  });
}

/** Páginas com ajuste feito à mão. */
export const adjustedPagesOf = (layout: MeasureLayout): number[] =>
  Object.keys(layout.boundaries).map(Number);

/** Páginas que o usuário mandou ignorar. */
export const ignoredPagesOf = (layout: MeasureLayout): number[] =>
  Object.entries(layout.systems)
    .filter(([, systems]) => systems === null)
    .map(([page]) => Number(page));

/**
 * Guarda o resultado do processamento. Uma página em `resetPages` perde os
 * ajustes feitos à mão, com os saltos que saem dela ou chegam a ela; nas
 * outras, o que foi ajustado continua valendo.
 */
export function withProcessedPages(
  layout: MeasureLayout,
  processed: ReadonlyMap<number, PackedSystem[] | null>,
  resetPages: ReadonlySet<number>,
): MeasureLayout {
  const kept = ([key]: [string, unknown]) => !resetPages.has(Number(key.split(':', 1)[0]));
  const keep = <T>(record: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(record).filter(kept));
  return {
    systems: { ...layout.systems, ...Object.fromEntries(processed) },
    boundaries: keep(layout.boundaries),
    bars: keep(layout.bars),
    measures: keep(layout.measures),
    jumps: layout.jumps.filter(
      (jump) =>
        !resetPages.has(jump.from.pageNumber) &&
        (jump.to === 'end' || !resetPages.has(jump.to.pageNumber)),
    ),
  };
}
