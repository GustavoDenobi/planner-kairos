import { describe, expect, it } from 'vitest';
import {
  buildLessonGate,
  buildLessonSequence,
  fileLessonProgress,
  isFileFullyLocked,
  lockedPagesForFile,
  lockedTocEntryIds,
  summarizeLessonReleases,
  type LessonUnit,
} from './lesson-release';

function gateWith(lessons: LessonUnit[], indexes: number[]) {
  return buildLessonGate(
    lessons,
    indexes.map((index) => lessons[index]),
  );
}

function file(id: string, sortOrder: number, kind: 'score' | 'audio' = 'score') {
  return { id, kind, sortOrder, title: `Arquivo ${id}` };
}

function toc(
  id: string,
  pieceFileId: string,
  sortOrder: number,
  targetPageNumber: number,
  endPageNumber: number | null = null,
) {
  return { id, pieceFileId, label: `Lição ${id}`, sortOrder, targetPageNumber, endPageNumber };
}

describe('buildLessonSequence', () => {
  it('treats each score file without TOC as one lesson, in file order', () => {
    const lessons = buildLessonSequence([file('b', 2), file('a', 1), file('x', 0, 'audio')], []);
    expect(lessons.map((lesson) => [lesson.index, lesson.pieceFileId, lesson.tocEntryId])).toEqual([
      [0, 'a', null],
      [1, 'b', null],
    ]);
  });

  it('expands TOC entries into lessons and infers end pages', () => {
    const lessons = buildLessonSequence(
      [file('f', 0)],
      [toc('t2', 'f', 1, 5), toc('t1', 'f', 0, 3), toc('t3', 'f', 2, 8, 9)],
    );
    expect(lessons.map((lesson) => [lesson.tocEntryId, lesson.startPage, lesson.endPage])).toEqual([
      ['t1', 3, 4],
      ['t2', 5, 7],
      ['t3', 8, 9],
    ]);
  });

  it('mixes files with and without TOC', () => {
    const lessons = buildLessonSequence(
      [file('a', 0), file('b', 1)],
      [toc('t1', 'b', 0, 1), toc('t2', 'b', 1, 2)],
    );
    expect(lessons.map((lesson) => lesson.tocEntryId ?? lesson.pieceFileId)).toEqual([
      'a',
      't1',
      't2',
    ]);
  });
});

describe('page locking', () => {
  const lessons = buildLessonSequence(
    [file('f', 0)],
    [toc('t1', 'f', 0, 3), toc('t2', 'f', 1, 5), toc('t3', 'f', 2, 8)],
  );

  it('leaves pages before the first lesson open and locks unreleased ranges', () => {
    const locked = lockedPagesForFile(gateWith(lessons, [0]), 'f', 10);
    expect([...locked].sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10]);
  });

  it('locks nothing when every lesson is released', () => {
    expect(lockedPagesForFile(gateWith(lessons, [0, 1, 2]), 'f', 10).size).toBe(0);
  });

  it('keeps a page open when it also belongs to a released lesson', () => {
    const overlapping = buildLessonSequence(
      [file('f', 0)],
      [toc('t1', 'f', 0, 1, 3), toc('t2', 'f', 1, 3, 4)],
    );
    const locked = lockedPagesForFile(gateWith(overlapping, [0]), 'f', 4);
    expect([...locked]).toEqual([4]);
  });

  it('lists locked TOC entries', () => {
    expect([...lockedTocEntryIds(gateWith(lessons, [0, 1]))]).toEqual(['t3']);
  });
});

describe('file locking', () => {
  const lessons = buildLessonSequence(
    [file('a', 0), file('b', 1), file('c', 2)],
    [toc('t1', 'c', 0, 1)],
  );

  it('locks whole files beyond the released count, never files with TOC', () => {
    const gate = gateWith(lessons, [0]);
    expect(isFileFullyLocked(gate, 'a')).toBe(false);
    expect(isFileFullyLocked(gate, 'b')).toBe(true);
    expect(isFileFullyLocked(gate, 'c')).toBe(false);
  });

  it('reports per-file progress', () => {
    expect(fileLessonProgress(gateWith(lessons, [0, 1]), 'c')).toEqual({
      released: 0,
      total: 1,
    });
  });
});

describe('non-cumulative release', () => {
  const lessons = buildLessonSequence(
    [file('f', 0)],
    [toc('t1', 'f', 0, 1, 2), toc('t2', 'f', 1, 3, 4), toc('t3', 'f', 2, 5, 6)],
  );

  it('opens only the lessons released, even out of order', () => {
    const locked = lockedPagesForFile(gateWith(lessons, [2]), 'f', 6);
    expect([...locked].sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
  });
});

describe('summarizeLessonReleases', () => {
  const lessons = buildLessonSequence([file('a', 0), file('b', 1)], []);

  it('counts distinct existing lessons and keeps the latest date', () => {
    const summary = summarizeLessonReleases(lessons, [
      { pieceFileId: 'a', tocEntryId: null, releasedAt: '2026-11-01T10:00:00Z' },
      { pieceFileId: 'b', tocEntryId: null, releasedAt: '2026-11-20T10:00:00Z' },
      { pieceFileId: 'gone', tocEntryId: null, releasedAt: '2026-11-30T10:00:00Z' },
    ]);
    expect(summary).toEqual({ released: 2, total: 2, lastReleasedAt: '2026-11-20T10:00:00Z' });
  });

  it('reports nothing released', () => {
    expect(summarizeLessonReleases(lessons, [])).toEqual({
      released: 0,
      total: 2,
      lastReleasedAt: null,
    });
  });
});
