import { describe, expect, it } from 'vitest';
import type { PieceListItem } from '../data/repertoire';
import { filterPieces, NO_CATEGORY, type PieceSort } from './piece-list';

const piece = (
  title: string,
  composer: string | null,
  categoryId: string | null,
  day: number,
): PieceListItem => ({
  id: title,
  title,
  composer,
  categoryId,
  createdAt: `2026-01-0${day}`,
  scoreFileId: null,
});

const pieces = [
  piece('Zarabanda', 'Händel', 'c1', 1),
  piece('Ária', null, null, 3),
  piece('Bolero', 'Ravel', 'c1', 2),
];

const titles = (search: string, categoryId: string, sort: PieceSort) =>
  filterPieces(pieces, { search, categoryId, sort }).map(({ title }) => title);

describe('filterPieces', () => {
  it('ordena em português, com quem não tem compositor no fim', () => {
    expect(titles('', '', 'titulo')).toEqual(['Ária', 'Bolero', 'Zarabanda']);
    expect(titles('', '', 'compositor')).toEqual(['Zarabanda', 'Bolero', 'Ária']);
    expect(titles('', '', 'recentes')).toEqual(['Ária', 'Bolero', 'Zarabanda']);
  });

  it('busca sem acento e filtra por categoria', () => {
    expect(titles('handel', '', 'titulo')).toEqual(['Zarabanda']);
    expect(titles('', 'c1', 'titulo')).toEqual(['Bolero', 'Zarabanda']);
    expect(titles('', NO_CATEGORY, 'titulo')).toEqual(['Ária']);
  });
});
