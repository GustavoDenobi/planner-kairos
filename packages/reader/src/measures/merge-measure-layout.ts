import type { MeasureJump, SystemBand } from '../render';
import type { MeasureLayout } from './measure-layout';

const pageOf = (key: string) => Number(key.split(':', 1)[0]);

/** Texto igual para conteúdos iguais: o banco devolve as chaves em outra ordem. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, item]) => `${key}:${stable(item)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

const onPage = <T>(record: Record<string, T>, page: number): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([key]) => pageOf(key) === page));

/** Onde fica cada compasso da página: é a isto que mudanças e saltos se referem. */
const structureOf = (layout: MeasureLayout, page: number) =>
  stable([layout.boundaries[page] ?? null, onPage(layout.bars, page)]);

/** O que foi marcado nos compassos da página, com os saltos que saem dela. */
const marksOf = (layout: MeasureLayout, page: number) =>
  stable([
    onPage(layout.measures, page),
    layout.jumps
      .filter((jump) => jump.from.pageNumber === page)
      .map(stable)
      .sort(),
  ]);

function pagesOf(layout: MeasureLayout): number[] {
  return [
    ...Object.keys(layout.systems),
    ...Object.keys(layout.boundaries),
    ...Object.keys(layout.bars),
    ...Object.keys(layout.measures),
  ]
    .map(pageOf)
    .concat(layout.jumps.map((jump) => jump.from.pageNumber));
}

export function sameMeasureLayout(a: MeasureLayout, b: MeasureLayout): boolean {
  if (a === b) return true;
  return [...new Set([...pagesOf(a), ...pagesOf(b)])].every(
    (page) =>
      stable(a.systems[page]) === stable(b.systems[page]) &&
      structureOf(a, page) === structureOf(b, page) &&
      marksOf(a, page) === marksOf(b, page),
  );
}

/**
 * O que o processamento achou na página. Processada pela primeira vez aqui e
 * lá, vale o de lá; processada de novo aqui, vale o daqui.
 */
function mergedSystems(
  base: MeasureLayout,
  mine: MeasureLayout,
  theirs: MeasureLayout,
  page: number,
) {
  const [before, here, there] = [base.systems[page], mine.systems[page], theirs.systems[page]];
  const changed =
    here !== undefined &&
    (before === undefined ? there === undefined : stable(before) !== stable(here));
  return changed ? here : there;
}

/**
 * Aplica sobre `theirs` o que mudou de `base` para `mine`, página a página: a
 * página mudada aqui vale inteira, as outras ficam como estão em `theirs`. Um
 * salto cuja página de destino ficou com outros compassos cai, para não levar
 * ao lugar errado.
 */
export function mergeMeasureLayouts(
  base: MeasureLayout,
  mine: MeasureLayout,
  theirs: MeasureLayout,
): MeasureLayout {
  const pages = [...new Set([...pagesOf(base), ...pagesOf(mine), ...pagesOf(theirs)])];
  const sourceOf = new Map<number, MeasureLayout>(
    pages.map((page) => {
      const sameMarks = marksOf(base, page) === marksOf(mine, page);
      if (sameMarks && structureOf(base, page) === structureOf(mine, page)) return [page, theirs];
      // Aqui a página só foi congelada (destino de um salto): se lá ela já tem ajuste, vale o de lá.
      const onlyFrozen = sameMarks && !base.boundaries[page] && Boolean(mine.boundaries[page]);
      return [page, onlyFrozen && theirs.boundaries[page] ? theirs : mine];
    }),
  );

  const merged: MeasureLayout = { systems: {}, boundaries: {}, bars: {}, measures: {}, jumps: [] };
  for (const [page, source] of sourceOf) {
    const systems = mergedSystems(base, mine, theirs, page);
    if (systems !== undefined) merged.systems[page] = systems;
    const boundaries = source.boundaries[page];
    if (boundaries) merged.boundaries[page] = boundaries;
    Object.assign(merged.bars, onPage(source.bars, page));
    Object.assign(merged.measures, onPage(source.measures, page));
  }
  for (const [page, source] of sourceOf) {
    merged.jumps.push(
      ...source.jumps.filter(
        (jump: MeasureJump) =>
          jump.from.pageNumber === page &&
          (jump.to === 'end' ||
            structureOf(source, jump.to.pageNumber) === structureOf(merged, jump.to.pageNumber)),
      ),
    );
  }
  return merged;
}

/**
 * Grava as divisões e barras da página como estão agora. Os ajustes apontam
 * para "página, sistema, compasso": sem isto, processar o arquivo de novo os
 * levaria para o compasso errado.
 */
export function withFrozenPage(
  layout: MeasureLayout,
  page: number,
  bands: readonly SystemBand[],
): MeasureLayout {
  if (bands.length === 0) return layout;
  const bars = { ...layout.bars };
  bands.forEach((band, index) => {
    bars[`${page}:${index}`] ??= band.bars ?? [];
  });
  return {
    ...layout,
    boundaries: {
      ...layout.boundaries,
      [page]: layout.boundaries[page] ?? [
        ...bands.map((band) => band.top),
        bands[bands.length - 1]!.bottom,
      ],
    },
    bars,
  };
}
