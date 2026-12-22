import type { ViewEntry } from '@/application/offline/view-changes';
import { programUnitIdentityKey } from '@/domain/agenda';
import type {
  ReadingPlaylist,
  ReadingPlaylistDetail,
  ReadingPlaylistItemDetail,
} from '@/domain/repertoire';

export const SETLIST_HEADER_KEY = 'header';

type SetlistEntry = Pick<
  ReadingPlaylistItemDetail,
  | 'pieceFileId'
  | 'startPage'
  | 'endPage'
  | 'startMeasure'
  | 'endMeasure'
  | 'pieceFileTocEntryId'
  | 'navigationShortcutId'
>;

/** Salvar recria os itens com outros ids: a partitura, o trecho e a repetição identificam a linha. */
export function setlistEntryKeys(items: readonly SetlistEntry[]): string[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const identity = programUnitIdentityKey(item);
    const count = (seen.get(identity) ?? 0) + 1;
    seen.set(identity, count);
    return `${identity}#${count}`;
  });
}

/** Posição do item em outra versão do mesmo setlist; -1 se saiu. */
export function findSetlistEntry(
  from: ReadingPlaylistDetail,
  index: number,
  to: ReadingPlaylistDetail,
): number {
  const key = setlistEntryKeys(from.items)[index];
  return key === undefined ? -1 : setlistEntryKeys(to.items).indexOf(key);
}

export function describeSetlist(playlist: ReadingPlaylistDetail): ViewEntry[] {
  const keys = setlistEntryKeys(playlist.items);
  return [
    { key: SETLIST_HEADER_KEY, slot: 'header', content: playlist.name },
    ...playlist.items.map((item, index) => ({
      key: keys[index],
      slot: 'items',
      content: {
        piece: item.pieceTitle,
        deleted: item.pieceDeleted,
        category: item.pieceCategory,
        file: item.fileTitle,
        label: item.label,
        notes: item.notes,
        parts: item.partLinks.map((link) => `${link.partId}:${link.partDivisionId ?? ''}`).sort(),
        pages: [
          item.pieceFileTocEntryTargetPage,
          item.pieceFileTocEntryEndPage,
          item.navigationShortcutTargetPage,
        ],
      },
    })),
  ];
}

/** Dá aos itens que continuam os ids que já estão na tela, para a partitura aberta não recarregar. */
export function keepSetlistItemIds(
  current: ReadingPlaylistDetail,
  next: ReadingPlaylistDetail,
): ReadingPlaylistDetail {
  const currentKeys = setlistEntryKeys(current.items);
  const idByKey = new Map(current.items.map((item, index) => [currentKeys[index], item.id]));
  const nextKeys = setlistEntryKeys(next.items);
  return {
    ...next,
    items: next.items.map((item, index) => ({
      ...item,
      id: idByKey.get(nextKeys[index]) ?? item.id,
    })),
  };
}

export function describeSetlistList(playlists: ReadingPlaylist[]): ViewEntry[] {
  return playlists.map((playlist) => ({
    key: playlist.id,
    slot: 'active',
    content: [playlist.name, playlist.sourceEventKind],
  }));
}
