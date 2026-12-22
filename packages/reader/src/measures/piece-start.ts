import type { MeasurePosition } from '../render';

type SystemPlace = { pageNumber: number; index: number };
/** Só o que importa aqui: as linhas de cada página e onde o Sumário aponta. */
type SystemsByPage = ReadonlyMap<number, readonly { tocEntries: readonly unknown[] }[]>;

/**
 * D.C.: o primeiro compasso da peça (item do Sumário) da linha no topo da
 * tela. Numa página sem linhas (capa, texto, ignorada), vale a próxima música;
 * se não houver mais nenhuma, a anterior.
 */
export function pieceStartFrom(
  top: SystemPlace,
  systems: SystemsByPage,
  numPages: number,
): MeasurePosition {
  const count = (page: number) => systems.get(page)?.length ?? 0;
  let { pageNumber, index } = top;
  if (count(pageNumber) === 0) {
    let next = pageNumber + 1;
    while (next <= numPages && count(next) === 0) next += 1;
    if (next <= numPages) {
      pageNumber = next;
      index = 0;
    }
  }
  while ((systems.get(pageNumber)?.[index]?.tocEntries.length ?? 0) === 0) {
    if (index > 0) {
      index -= 1;
      continue;
    }
    let previous = pageNumber - 1;
    while (previous >= 1 && count(previous) === 0) previous -= 1;
    if (previous < 1) break;
    pageNumber = previous;
    index = count(previous) - 1;
  }
  return { pageNumber, index, measure: 0 };
}
