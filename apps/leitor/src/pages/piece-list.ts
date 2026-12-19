import { matchesSearchText } from '@kairos/ui/normalize-search-text';
import type { PieceListItem } from '../data/repertoire';

export const PIECE_SORT_OPTIONS = [
  { value: 'titulo', label: 'Ordem alfabética (A–Z)' },
  { value: 'compositor', label: 'Compositor (A–Z)' },
  { value: 'recentes', label: 'Mais recentes' },
  { value: 'antigas', label: 'Mais antigas' },
] as const;

export type PieceSort = (typeof PIECE_SORT_OPTIONS)[number]['value'];

export const DEFAULT_PIECE_SORT: PieceSort = 'titulo';
export const NO_CATEGORY = 'sem-categoria';

export function parsePieceSort(value: string | null): PieceSort {
  return PIECE_SORT_OPTIONS.find((option) => option.value === value)?.value ?? DEFAULT_PIECE_SORT;
}

// O SQLite não ordena acentos como em português.
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
const byTitle = (a: PieceListItem, b: PieceListItem) => collator.compare(a.title, b.title);

const COMPARE: Record<PieceSort, (a: PieceListItem, b: PieceListItem) => number> = {
  titulo: byTitle,
  // Sem compositor vai para o fim.
  compositor: (a, b) =>
    Number(!a.composer) - Number(!b.composer) ||
    collator.compare(a.composer ?? '', b.composer ?? '') ||
    byTitle(a, b),
  recentes: (a, b) => b.createdAt.localeCompare(a.createdAt) || byTitle(a, b),
  antigas: (a, b) => a.createdAt.localeCompare(b.createdAt) || byTitle(a, b),
};

export function filterPieces(
  pieces: PieceListItem[],
  filters: { search: string; categoryId: string; sort: PieceSort },
): PieceListItem[] {
  return pieces
    .filter(
      (piece) =>
        (!filters.categoryId || (piece.categoryId ?? NO_CATEGORY) === filters.categoryId) &&
        matchesSearchText(`${piece.title} ${piece.composer ?? ''}`, filters.search),
    )
    .sort(COMPARE[filters.sort]);
}
