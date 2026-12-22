import { describe, expect, it } from 'vitest';
import { pieceStartFrom } from './piece-start';

const line = { tocEntries: [] };
const lesson = { tocEntries: ['lição'] };
/** 1 e 2: capa; 3 e 5: lição 1, com uma figura no meio; 6: lição 2; 7: texto. */
const systems = new Map([
  [1, []],
  [3, [lesson, line]],
  [4, []],
  [5, [line, line]],
  [6, [line, lesson, line]],
  [7, []],
]);
const from = (pageNumber: number, index = 0) => {
  const start = pieceStartFrom({ pageNumber, index }, systems, 7);
  return `${start.pageNumber}:${start.index}`;
};

describe('pieceStartFrom', () => {
  it('volta ao começo da peça que está na tela', () => {
    expect(from(5, 1)).toBe('3:0');
    expect(from(6, 2)).toBe('6:1');
  });

  it('na capa, começa na primeira música', () => {
    expect(from(1)).toBe('3:0');
    expect(from(2)).toBe('3:0');
  });

  it('numa figura no meio da peça, começa a peça; depois da última música, a última', () => {
    expect(from(4)).toBe('3:0');
    expect(from(7)).toBe('6:1');
  });

  it('sem Sumário, começa na primeira linha do arquivo', () => {
    const plain = new Map([
      [1, []],
      [2, [line, line]],
    ]);
    expect(pieceStartFrom({ pageNumber: 1, index: 0 }, plain, 2)).toEqual({
      pageNumber: 2,
      index: 0,
      measure: 0,
    });
  });
});
