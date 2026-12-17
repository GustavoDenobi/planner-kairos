import { describe, expect, it } from 'vitest';
import {
  normalizePartSplitSegments,
  partSplitFileName,
  partSplitPageIndexes,
  partSplitUncoveredPages,
  validatePartSplitSegments,
  type PartSplitSegment,
} from './part-split';

function segment(label: string, startPage: number, endPage: number): PartSplitSegment {
  return { label, startPage, endPage, partId: null, partDivisionId: null };
}

describe('normalizePartSplitSegments', () => {
  it('sorts, clamps to the page count and drops ranges outside the file', () => {
    const result = normalizePartSplitSegments(
      [segment('Trompete', 5, 9), segment(' Flauta ', 1, 2), segment('Fantasma', 12, 13)],
      8,
    );
    expect(result).toEqual([segment('Flauta', 1, 2), segment('Trompete', 5, 8)]);
  });

  it('resolves overlaps by keeping the earlier range', () => {
    const result = normalizePartSplitSegments(
      [segment('A', 1, 3), segment('B', 3, 5), segment('C', 4, 4)],
      10,
    );
    expect(result).toEqual([segment('A', 1, 3), segment('B', 4, 5)]);
  });

  it('fixes an end page before the start page', () => {
    expect(normalizePartSplitSegments([segment('A', 4, 2)], 10)).toEqual([segment('A', 4, 4)]);
  });
});

describe('validatePartSplitSegments', () => {
  it('accepts consecutive ranges', () => {
    expect(validatePartSplitSegments([segment('A', 1, 2), segment('B', 3, 4)], 4)).toBeNull();
  });

  it('rejects empty, unnamed, out-of-range and overlapping ranges', () => {
    expect(validatePartSplitSegments([], 4)).toBe('no_segments');
    expect(validatePartSplitSegments([segment('  ', 1, 2)], 4)).toBe('empty_label');
    expect(validatePartSplitSegments([segment('A', 1, 5)], 4)).toBe('invalid_range');
    expect(validatePartSplitSegments([segment('A', 1, 3), segment('B', 3, 4)], 4)).toBe(
      'overlapping_ranges',
    );
  });

  it('rejects a single range that is the whole file (nothing to split)', () => {
    expect(validatePartSplitSegments([segment('A', 1, 4)], 4)).toBe('single_segment_whole_file');
    expect(validatePartSplitSegments([segment('A', 2, 4)], 4)).toBeNull();
  });
});

describe('page helpers', () => {
  it('lists zero-based page indexes of a range', () => {
    expect(partSplitPageIndexes(segment('A', 3, 5))).toEqual([2, 3, 4]);
  });

  it('lists pages no range covers', () => {
    expect(partSplitUncoveredPages([segment('A', 2, 3), segment('B', 5, 5)], 6)).toEqual([1, 4, 6]);
  });

  it('builds a safe file name', () => {
    expect(partSplitFileName('Clarinete em Si♭ 1/2')).toBe('Clarinete em Si♭ 1 2.pdf');
    expect(partSplitFileName('  ')).toBe('parte.pdf');
  });
});
