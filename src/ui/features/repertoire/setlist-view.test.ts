import { describe, expect, it } from 'vitest';
import { compareViews } from '@/application/offline/view-changes';
import type { ReadingPlaylistDetail, ReadingPlaylistItemDetail } from '@/domain/repertoire';
import { describeSetlist, findSetlistEntry, keepSetlistItemIds } from './setlist-view';

function item(
  id: string,
  pieceFileId: string,
  changes: Partial<ReadingPlaylistItemDetail> = {},
): ReadingPlaylistItemDetail {
  return {
    id,
    playlistId: 's1',
    organizationId: 'o1',
    pieceFileId,
    sortOrder: 0,
    label: null,
    notes: null,
    referenceKind: null,
    startPage: null,
    endPage: null,
    pieceFileTocEntryId: null,
    navigationShortcutId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    pieceId: `piece-${pieceFileId}`,
    pieceTitle: pieceFileId,
    pieceDeleted: false,
    pieceCategory: null,
    fileTitle: pieceFileId,
    partLinks: [],
    pieceFileTocEntryTargetPage: null,
    pieceFileTocEntryEndPage: null,
    navigationShortcutTargetPage: null,
    ...changes,
  };
}

function setlist(...items: ReadingPlaylistItemDetail[]): ReadingPlaylistDetail {
  return {
    id: 's1',
    organizationId: 'o1',
    ownerUserId: 'u1',
    name: 'Culto',
    sourceEventId: null,
    sourceEventKind: null,
    sourceEventAudience: null,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    items,
  };
}

const compare = (a: ReadingPlaylistDetail, b: ReadingPlaylistDetail) =>
  compareViews(describeSetlist(a), describeSetlist(b)).kind;

describe('setlist view', () => {
  it('ignores the new ids that saving gives to the items', () => {
    expect(compare(setlist(item('a', 'f1')), setlist(item('z', 'f1')))).toBe('same');
  });

  it('tells a changed text from a changed order', () => {
    const current = setlist(item('a', 'f1'), item('b', 'f2'));
    expect(compare(current, setlist(item('a', 'f1', { notes: 'lento' }), item('b', 'f2')))).toBe(
      'inPlace',
    );
    expect(compare(current, setlist(item('b', 'f2'), item('a', 'f1')))).toBe('layout');
  });

  it('finds the open score by its excerpt when the file appears more than once', () => {
    const lessonA = { referenceKind: 'page' as const, startPage: 3, endPage: 4 };
    const lessonB = { referenceKind: 'page' as const, startPage: 9, endPage: 9 };
    const current = setlist(item('a', 'book', lessonA), item('b', 'book', lessonB));
    const next = setlist(
      item('x', 'book', { referenceKind: 'page', startPage: 1, endPage: 1 }),
      item('y', 'book', lessonA),
    );
    expect(findSetlistEntry(current, 0, next)).toBe(1);
    expect(findSetlistEntry(current, 1, next)).toBe(-1);
    expect(findSetlistEntry(current, 7, next)).toBe(-1);
  });

  it('tells repetitions of the same score apart', () => {
    const current = setlist(item('a', 'f1'), item('b', 'f2'), item('c', 'f1'));
    expect(findSetlistEntry(current, 2, setlist(item('x', 'f1'), item('y', 'f1')))).toBe(1);
  });

  it('keeps the ids on screen for the items that stay', () => {
    const kept = keepSetlistItemIds(
      setlist(item('a', 'f1'), item('b', 'f2')),
      setlist(item('x', 'f3'), item('y', 'f2'), item('z', 'f1')),
    );
    expect(kept.items.map((entry) => entry.id)).toEqual(['x', 'b', 'a']);
  });
});
