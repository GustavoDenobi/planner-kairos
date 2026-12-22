import { formatMeasureRange, measureRangeOf } from './measure-range';
import type { PieceFilePartLink } from './piece-file';
import type { EventKind, ProgramItemUnitDetail, ProgramItemUnitInput } from '@/domain/agenda';

export type ReadingPlaylistPieceCategory = {
  name: string;
  slug: string;
  color: string | null;
};

/** Audiência do evento no momento em que a playlist foi criada a partir dele. */
export type ReadingPlaylistSourceEventAudience = {
  musicianIds: string[];
  groupIds: string[];
};

export type ReadingPlaylist = {
  id: string;
  organizationId: string;
  ownerUserId: string;
  name: string;
  sourceEventId: string | null;
  sourceEventKind: EventKind | null;
  /** Null quando não há músicos nem grupos no snapshot. */
  sourceEventAudience: ReadingPlaylistSourceEventAudience | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReadingPlaylistItemReferenceKind = 'page' | 'toc' | 'shortcut';

export type ReadingPlaylistItem = {
  id: string;
  playlistId: string;
  organizationId: string;
  pieceFileId: string;
  sortOrder: number;
  label: string | null;
  notes: string | null;
  referenceKind: ReadingPlaylistItemReferenceKind | null;
  startPage: number | null;
  endPage: number | null;
  /** Trecho por compassos (ver `MeasureRange`); cópias antigas não têm. */
  startMeasure?: number | null;
  endMeasure?: number | null;
  pieceFileTocEntryId: string | null;
  navigationShortcutId: string | null;
  createdAt: string;
};

export type ReadingPlaylistItemDetail = ReadingPlaylistItem & {
  pieceId: string;
  pieceTitle: string;
  pieceDeleted: boolean;
  pieceCategory: ReadingPlaylistPieceCategory | null;
  fileTitle: string;
  partLinks: PieceFilePartLink[];
  pieceFileTocEntryTargetPage: number | null;
  pieceFileTocEntryEndPage: number | null;
  navigationShortcutTargetPage: number | null;
};

export type ReadingPlaylistDetail = ReadingPlaylist & {
  items: ReadingPlaylistItemDetail[];
};

export type CreateReadingPlaylistItemInput = {
  pieceFileId: string;
  label?: string | null;
  notes?: string | null;
  referenceKind?: ReadingPlaylistItemReferenceKind | null;
  startPage?: number | null;
  endPage?: number | null;
  startMeasure?: number | null;
  endMeasure?: number | null;
  pieceFileTocEntryId?: string | null;
  navigationShortcutId?: string | null;
};

export type CreateReadingPlaylistInput = {
  name: string;
  sourceEventId?: string | null;
  /**
   * Obrigatório quando `sourceEventId` está preenchido.
   * Arrays vazios são válidos (evento sem audiência).
   */
  sourceEventAudience?: ReadingPlaylistSourceEventAudience | null;
  items: CreateReadingPlaylistItemInput[];
};

export type UpdateReadingPlaylistInput = {
  name?: string;
  sourceEventId?: string | null;
  /**
   * Ao limpar `sourceEventId`, o repositório zera o snapshot.
   * Trocar o evento exige um snapshot novo (carregado do evento).
   */
  sourceEventAudience?: ReadingPlaylistSourceEventAudience | null;
};

export function snapshotSourceEventAudienceFromEvent(
  musicians: ReadonlyArray<{ id: string }>,
  groups: ReadonlyArray<{ id: string }>,
): ReadingPlaylistSourceEventAudience {
  return {
    musicianIds: uniqueTrimmedIds(musicians.map((musician) => musician.id)),
    groupIds: uniqueTrimmedIds(groups.map((group) => group.id)),
  };
}

export function normalizeSourceEventAudience(
  audience: ReadingPlaylistSourceEventAudience | null | undefined,
): ReadingPlaylistSourceEventAudience | null {
  if (!audience) {
    return null;
  }

  const musicianIds = uniqueTrimmedIds(audience.musicianIds);
  const groupIds = uniqueTrimmedIds(audience.groupIds);
  if (musicianIds.length === 0 && groupIds.length === 0) {
    return null;
  }

  return { musicianIds, groupIds };
}

function uniqueTrimmedIds(ids: ReadonlyArray<string>): string[] {
  return [...new Set(ids.map((id) => id.trim()).filter((id) => id.length > 0))];
}

const OPEN_AT_PAGE_NOTE = /^(.*?)(?:\s*·\s*)?Abrir na p\.\s*(\d+)\s*$/i;

export function splitPlaylistItemNotes(notes: string | null | undefined): {
  observation: string | null;
  startPage: number | null;
} {
  const trimmed = notes?.trim() ?? '';
  if (!trimmed) {
    return { observation: null, startPage: null };
  }

  const match = trimmed.match(OPEN_AT_PAGE_NOTE);
  if (!match) {
    return { observation: trimmed, startPage: null };
  }

  const observation = match[1]?.trim() || null;
  const page = Number.parseInt(match[2] ?? '', 10);
  return {
    observation,
    startPage: Number.isInteger(page) && page > 0 ? page : null,
  };
}

export type PlaylistItemOpenPageSource = {
  referenceKind?: ReadingPlaylistItemReferenceKind | null;
  startPage?: number | null;
  startMeasure?: number | null;
  pieceFileTocEntryId?: string | null;
  pieceFileTocEntryTargetPage?: number | null;
  navigationShortcutId?: string | null;
  navigationShortcutTargetPage?: number | null;
  notes?: string | null;
};

export type PlaylistItemPageLookup = {
  tocTargetPage?: number | null;
  shortcutTargetPage?: number | null;
};

function positivePage(page: number | null | undefined): number | null {
  return page != null && Number.isInteger(page) && page > 0 ? page : null;
}

/** "Lightly Row, c. 9–16": o nome do trecho com os compassos; null na partitura inteira. */
export function playlistItemLabel(item: {
  label: string | null;
  startMeasure?: number | null;
  endMeasure?: number | null;
}): string | null {
  const range = measureRangeOf(item);
  return (
    [item.label?.trim(), range && formatMeasureRange(range)].filter(Boolean).join(', ') || null
  );
}

export function resolvePlaylistItemOpenPage(
  item: PlaylistItemOpenPageSource,
  lookup?: PlaylistItemPageLookup,
): number | null {
  if (item.referenceKind === undefined) {
    return splitPlaylistItemNotes(item.notes).startPage;
  }

  if (item.referenceKind === 'toc') {
    if (!item.pieceFileTocEntryId) {
      return null;
    }
    if (item.startMeasure != null && positivePage(item.startPage) !== null) {
      return positivePage(item.startPage);
    }
    return positivePage(lookup?.tocTargetPage ?? item.pieceFileTocEntryTargetPage);
  }

  if (item.referenceKind === 'shortcut') {
    if (!item.navigationShortcutId) {
      return null;
    }
    return positivePage(lookup?.shortcutTargetPage ?? item.navigationShortcutTargetPage);
  }

  if (item.referenceKind === 'page') {
    return positivePage(item.startPage);
  }

  return null;
}

/**
 * Página de entrada ao voltar do item seguinte: a última do trecho, ou a de
 * abertura quando o fim dele não foi informado. Sem trecho, a última da partitura.
 */
export function resolvePlaylistItemLastPage(
  item: PlaylistItemOpenPageSource & {
    endPage?: number | null;
    pieceFileTocEntryEndPage?: number | null;
  },
  numPages: number,
): number {
  const openPage = resolvePlaylistItemOpenPage(item);
  if (openPage === null) {
    return numPages;
  }
  const endPage =
    item.referenceKind === 'page' || (item.startMeasure != null && item.endPage != null)
      ? item.endPage
      : item.referenceKind === 'toc'
        ? item.pieceFileTocEntryEndPage
        : null;
  return Math.min(Math.max(openPage, positivePage(endPage) ?? openPage), numPages);
}

export function playlistItemObservation(item: {
  referenceKind?: ReadingPlaylistItemReferenceKind | null;
  notes?: string | null;
} | null | undefined): string | null {
  if (!item) {
    return null;
  }
  if (item.referenceKind === undefined) {
    return splitPlaylistItemNotes(item.notes).observation;
  }
  const notes = item.notes?.trim() ?? '';
  return notes || null;
}

export function programUnitFromPlaylistItem(
  pieceFileId: string,
  item: Pick<
    CreateReadingPlaylistItemInput,
    | 'label'
    | 'startPage'
    | 'endPage'
    | 'startMeasure'
    | 'endMeasure'
    | 'pieceFileTocEntryId'
    | 'navigationShortcutId'
  >,
): ProgramItemUnitInput {
  const startPage = item.startPage ?? null;
  let endPage = item.endPage ?? null;
  if (startPage != null && endPage == null) {
    endPage = startPage;
  }

  return {
    pieceFileId,
    startPage,
    endPage,
    startMeasure: item.startMeasure ?? null,
    endMeasure: item.endMeasure ?? null,
    pieceFileTocEntryId: item.pieceFileTocEntryId ?? null,
    navigationShortcutId: item.navigationShortcutId ?? null,
    label: item.label?.trim() || null,
  };
}

export function playlistReferenceFromProgramUnit(unit: ProgramItemUnitDetail): {
  referenceKind: ReadingPlaylistItemReferenceKind | null;
  startPage: number | null;
  endPage: number | null;
  startMeasure: number | null;
  endMeasure: number | null;
  pieceFileTocEntryId: string | null;
  navigationShortcutId: string | null;
  label: string | null;
} {
  const measures = { startMeasure: unit.startMeasure ?? null, endMeasure: unit.endMeasure ?? null };
  if (unit.pieceFileTocEntryId) {
    return {
      referenceKind: 'toc',
      startPage: measures.startMeasure === null ? null : unit.startPage,
      endPage: measures.startMeasure === null ? null : unit.endPage,
      ...measures,
      pieceFileTocEntryId: unit.pieceFileTocEntryId,
      navigationShortcutId: null,
      label: unit.pieceFileTocEntryLabel?.trim() || unit.label?.trim() || null,
    };
  }

  if (unit.navigationShortcutId) {
    return {
      referenceKind: 'shortcut',
      startMeasure: null,
      endMeasure: null,
      startPage: null,
      endPage: null,
      pieceFileTocEntryId: null,
      navigationShortcutId: unit.navigationShortcutId,
      label: unit.navigationShortcutLabel?.trim() || unit.label?.trim() || null,
    };
  }

  if (unit.startPage != null || unit.endPage != null) {
    return {
      referenceKind: 'page',
      ...measures,
      startPage: unit.startPage,
      endPage: unit.endPage,
      pieceFileTocEntryId: null,
      navigationShortcutId: null,
      label: unit.label?.trim() || null,
    };
  }

  return {
    referenceKind: null,
    startMeasure: null,
    endMeasure: null,
    startPage: null,
    endPage: null,
    pieceFileTocEntryId: null,
    navigationShortcutId: null,
    label: unit.label?.trim() || null,
  };
}
