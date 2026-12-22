import { formatMeasureRange, measureRangeOf } from '@/domain/repertoire/measure-range';
import type { ProgramItemUnitDetail } from './program-item';

/** "Lightly Row, c. 9–16": os compassos entram junto do nome. */
function withMeasures(name: string, unit: ProgramItemUnitDetail): string {
  const range = measureRangeOf(unit);
  return range ? `${name}, ${formatMeasureRange(range)}` : name;
}

/** Páginas do item do sumário, ou só as dos compassos escolhidos nele. */
function tocPages(unit: ProgramItemUnitDetail): string | null {
  return unit.startMeasure != null
    ? formatPageRange(unit.startPage, unit.endPage)
    : formatPageRange(unit.pieceFileTocEntryTargetPage, unit.pieceFileTocEntryEndPage);
}

function formatPageRange(startPage: number | null, endPage: number | null): string | null {
  if (startPage == null && endPage == null) {
    return null;
  }
  if (startPage != null && endPage != null && endPage !== startPage) {
    return `p. ${startPage}–${endPage}`;
  }
  const page = startPage ?? endPage;
  return page != null ? `p. ${page}` : null;
}

export function formatProgramUnitDetail(unit: ProgramItemUnitDetail): string {
  const title = withMeasures(
    unit.label?.trim() || unit.pieceFileTocEntryLabel?.trim() || unit.pieceFileTitle,
    unit,
  );

  if (unit.pieceFileTocEntryId && unit.pieceFileTocEntryLabel) {
    return title;
  }

  if (unit.navigationShortcutId && unit.navigationShortcutLabel) {
    return `${title} (${unit.navigationShortcutLabel})`;
  }

  const pages = formatPageRange(unit.startPage, unit.endPage);
  return pages ? `${title} (${pages})` : title;
}

export function formatProgramUnitsSummary(units: ProgramItemUnitDetail[]): string | null {
  if (units.length === 0) {
    return null;
  }
  return units.map(formatProgramUnitSummaryPart).join(', ');
}

/** Como formatProgramUnitDetail, mas inclui as páginas dos itens do sumário. */
function formatProgramUnitSummaryPart(unit: ProgramItemUnitDetail): string {
  const detail = formatProgramUnitDetail(unit);
  if (!unit.pieceFileTocEntryId || !unit.pieceFileTocEntryLabel) {
    return detail;
  }
  const pages = tocPages(unit);
  return pages ? `${detail} (${pages})` : detail;
}

export function formatProgramUnitSegment(unit: ProgramItemUnitDetail): string | null {
  if (unit.pieceFileTocEntryId) {
    const name = unit.pieceFileTocEntryLabel?.trim() || unit.label?.trim() || null;
    if (!name) {
      return null;
    }
    const pages = tocPages(unit);
    const full = withMeasures(name, unit);
    return pages ? `${full} (${pages})` : full;
  }

  if (unit.navigationShortcutId && unit.navigationShortcutLabel?.trim()) {
    return unit.navigationShortcutLabel.trim();
  }

  const pages = formatPageRange(unit.startPage, unit.endPage);
  const range = measureRangeOf(unit);
  const label = unit.label?.trim() || null;
  const custom = label ? withMeasures(label, unit) : range && formatMeasureRange(range);
  if (custom && pages) {
    return `${custom} (${pages})`;
  }
  return pages ?? custom;
}
