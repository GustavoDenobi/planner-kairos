import { describe, expect, it } from 'vitest';
import {
  formatProgramUnitDetail,
  formatProgramUnitSegment,
  resolveProgramUnitStartPage,
  type ProgramItemUnitDetail,
} from '@/domain/agenda';
import { programUnitIdentityKey } from '@/domain/agenda/append-event-program-score';
import {
  formatMeasureRange,
  isValidMeasureRange,
  playlistReferenceFromProgramUnit,
  programUnitFromPlaylistItem,
  resolvePlaylistItemOpenPage,
} from '@/domain/repertoire';

const unit = {
  id: 'u',
  pieceFileId: 'f',
  sortOrder: 0,
  startPage: 5,
  endPage: 6,
  startMeasure: 9,
  endMeasure: 16,
  navigationShortcutId: null,
  pieceFileTocEntryId: 't',
  label: 'Lightly Row',
  pieceFileTitle: 'Violino 1',
  navigationShortcutLabel: null,
  navigationShortcutTargetPage: null,
  pieceFileTocEntryLabel: 'Lightly Row',
  pieceFileTocEntryTargetPage: 4,
  pieceFileTocEntryEndPage: 7,
} as ProgramItemUnitDetail;

describe('trecho por compassos', () => {
  it('escreve o intervalo', () => {
    expect(formatMeasureRange({ start: 9, end: 16 })).toBe('c. 9–16');
    expect(formatMeasureRange({ start: 9, end: 9 })).toBe('c. 9');
    expect(formatMeasureRange({ start: 0, end: null })).toBe('c. 0 em diante');
  });

  it('valida', () => {
    expect(isValidMeasureRange({ start: 0, end: null })).toBe(true);
    expect(isValidMeasureRange({ start: 4, end: 3 })).toBe(false);
    expect(isValidMeasureRange({ start: -1, end: null })).toBe(false);
  });

  it('na programação, mostra os compassos e abre na página deles', () => {
    expect(formatProgramUnitDetail(unit)).toBe('Lightly Row, c. 9–16');
    expect(formatProgramUnitSegment(unit)).toBe('Lightly Row, c. 9–16 (p. 5–6)');
    expect(resolveProgramUnitStartPage(unit)).toBe(5);
  });

  it('dois trechos da mesma lição são diferentes, e quem não usa compassos fica igual', () => {
    expect(programUnitIdentityKey(unit)).not.toBe(
      programUnitIdentityKey({ ...unit, startMeasure: 17, endMeasure: 20 }),
    );
    expect(programUnitIdentityKey({ ...unit, startMeasure: null, endMeasure: null })).toBe(
      programUnitIdentityKey({ ...unit, startMeasure: undefined, endMeasure: undefined }),
    );
  });

  it('vai para o setlist e volta', () => {
    const reference = playlistReferenceFromProgramUnit(unit);
    expect(reference).toMatchObject({
      referenceKind: 'toc',
      startPage: 5,
      endPage: 6,
      startMeasure: 9,
      endMeasure: 16,
    });
    expect(resolvePlaylistItemOpenPage({ ...reference, pieceFileTocEntryTargetPage: 4 })).toBe(5);
    expect(programUnitFromPlaylistItem('f', reference)).toMatchObject({
      pieceFileTocEntryId: 't',
      startMeasure: 9,
      endMeasure: 16,
    });
  });
});
