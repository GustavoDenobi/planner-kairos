import { describe, expect, it } from 'vitest';
import { filterPartsByName, filterPartsWithDivisionsByName } from './filter-parts';

const parts = [
  { id: 'a', name: 'Violino', divisions: [{ id: 'a1', name: 'I' }, { id: 'a2', name: 'II' }] },
  { id: 'b', name: 'Clarinete', divisions: [{ id: 'b1', name: 'Clarone' }] },
  { id: 'c', name: 'Trompa', divisions: [] },
];

describe('filterPartsByName', () => {
  it('returns everything for an empty query', () => {
    expect(filterPartsByName(parts, '  ')).toBe(parts);
  });

  it('matches ignoring accents and case and keeps given ids', () => {
    expect(filterPartsByName(parts, 'VIOL').map((p) => p.id)).toEqual(['a']);
    expect(filterPartsByName(parts, 'viol', ['c']).map((p) => p.id)).toEqual(['a', 'c']);
  });
});

describe('filterPartsWithDivisionsByName', () => {
  it('keeps all divisions when the part name matches', () => {
    expect(filterPartsWithDivisionsByName(parts, 'violino')).toEqual([parts[0]]);
  });

  it('keeps only matching divisions when only a division matches', () => {
    expect(filterPartsWithDivisionsByName(parts, 'clarone')).toEqual([
      { ...parts[1], divisions: [{ id: 'b1', name: 'Clarone' }] },
    ]);
  });

  it('drops parts with no match', () => {
    expect(filterPartsWithDivisionsByName(parts, 'tuba')).toEqual([]);
  });
});
