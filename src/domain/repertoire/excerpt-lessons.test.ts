import { describe, expect, it } from 'vitest';
import { excerptFileLessons, lockedExcerptLessons } from './excerpt-lessons';

const FILE = { id: 'f-1', kind: 'score' as const, sortOrder: 0, title: 'Método' };
const TOC = [
  { id: 't-1', pieceFileId: 'f-1', label: 'Lição 1', sortOrder: 0, targetPageNumber: 3, endPageNumber: null },
  { id: 't-2', pieceFileId: 'f-1', label: 'Lição 2', sortOrder: 1, targetPageNumber: 6, endPageNumber: null },
  { id: 't-3', pieceFileId: 'f-1', label: 'Lição 3', sortOrder: 2, targetPageNumber: 9, endPageNumber: 10 },
];
const LESSONS = excerptFileLessons(FILE, TOC);

function locked(
  excerpt: { tocEntryId?: string | null; startPage?: number | null; endPage?: number | null },
  released: string[] = [],
  groupRelease: string[] = [],
) {
  return lockedExcerptLessons({
    lessons: LESSONS,
    excerpt: {
      pieceFileId: 'f-1',
      tocEntryId: excerpt.tocEntryId ?? null,
      startPage: excerpt.startPage ?? null,
      endPage: excerpt.endPage ?? null,
    },
    releases: [
      ...released.map((tocEntryId) => ({ pieceFileId: 'f-1', tocEntryId, musicianId: 'm-1', groupId: null })),
      ...groupRelease.map((tocEntryId) => ({ pieceFileId: 'f-1', tocEntryId, musicianId: null, groupId: 'g-1' })),
    ],
    musicianId: 'm-1',
    groupIds: ['g-1'],
  }).map((lesson) => lesson.label);
}

describe('lockedExcerptLessons', () => {
  it('item do sumário: só a própria lição', () => {
    expect(locked({ tocEntryId: 't-2', startPage: 6 })).toEqual(['Lição 2']);
    expect(locked({ tocEntryId: 't-2', startPage: 6 }, ['t-2'])).toEqual([]);
    expect(locked({ tocEntryId: 't-2', startPage: 6 }, [], ['t-2'])).toEqual([]);
  });

  it('intervalo de páginas: todas as lições do intervalo', () => {
    expect(locked({ startPage: 4, endPage: 7 })).toEqual(['Lição 1', 'Lição 2']);
    expect(locked({ startPage: 4, endPage: 7 }, ['t-1'])).toEqual(['Lição 2']);
  });

  it('página fora de lição (capa) fica aberta', () => {
    expect(locked({ startPage: 1, endPage: 2 })).toEqual([]);
    expect(locked({ startPage: 1 })).toEqual([]);
  });

  it('partitura inteira: todas as lições', () => {
    expect(locked({})).toEqual(['Lição 1', 'Lição 2', 'Lição 3']);
  });

  it('partitura sem sumário é uma lição só', () => {
    const lessons = excerptFileLessons(FILE, []);
    const excerpt = { pieceFileId: 'f-1', tocEntryId: null, startPage: 2, endPage: 4 };
    expect(
      lockedExcerptLessons({ lessons, excerpt, releases: [], musicianId: 'm-1', groupIds: [] }),
    ).toHaveLength(1);
    expect(
      lockedExcerptLessons({
        lessons,
        excerpt,
        releases: [{ pieceFileId: 'f-1', tocEntryId: null, musicianId: 'm-1', groupId: null }],
        musicianId: 'm-1',
        groupIds: [],
      }),
    ).toEqual([]);
  });
});
