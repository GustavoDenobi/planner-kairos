import { describe, expect, it } from 'vitest';
import type { ProgramItemUnitDetail } from './program-item';
import { formatProgramUnitsSummary } from './program-units-format';

function unit(overrides: Partial<ProgramItemUnitDetail>): ProgramItemUnitDetail {
  return {
    id: 'u-1',
    pieceFileId: 'file-1',
    sortOrder: 0,
    startPage: null,
    endPage: null,
    navigationShortcutId: null,
    pieceFileTocEntryId: null,
    label: null,
    pieceFileTitle: 'Método',
    navigationShortcutLabel: null,
    navigationShortcutTargetPage: null,
    pieceFileTocEntryLabel: null,
    pieceFileTocEntryTargetPage: null,
    pieceFileTocEntryEndPage: null,
    ...overrides,
  };
}

describe('formatProgramUnitsSummary', () => {
  it('returns null without units', () => {
    expect(formatProgramUnitsSummary([])).toBeNull();
  });

  it('includes the page range of TOC entries', () => {
    const toc = {
      pieceFileTocEntryId: 'toc-1',
      pieceFileTocEntryLabel: '112.',
      label: '112.',
    };
    expect(
      formatProgramUnitsSummary([
        unit({ ...toc, pieceFileTocEntryTargetPage: 45, pieceFileTocEntryEndPage: 46 }),
      ]),
    ).toBe('112. (p. 45–46)');
    expect(
      formatProgramUnitsSummary([
        unit({ ...toc, pieceFileTocEntryTargetPage: 45, pieceFileTocEntryEndPage: 45 }),
      ]),
    ).toBe('112. (p. 45)');
  });

  it('keeps manual page ranges as before', () => {
    expect(formatProgramUnitsSummary([unit({ startPage: 3, endPage: 5 })])).toBe('Método (p. 3–5)');
  });
});
