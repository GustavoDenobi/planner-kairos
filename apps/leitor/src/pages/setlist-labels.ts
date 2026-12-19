import type { ScoreTocEntry } from '@kairos/reader/format';
import { WHOLE_SCORE, type SetlistItem, type SetlistItemInput } from '../data/setlists';

type Pages = Pick<SetlistItem, 'startPage' | 'endPage'>;

export function formatPages({ startPage, endPage }: Pages): string | null {
  if (startPage === null) {
    return null;
  }
  return endPage !== null && endPage !== startPage
    ? `p. ${startPage}–${endPage}`
    : `p. ${startPage}`;
}

/** Trecho do item, ou `null` quando é a partitura inteira. */
export function itemSegment(item: Pages & Pick<SetlistItem, 'segment'>): string | null {
  return [item.segment, formatPages(item)].filter(Boolean).join(' · ') || null;
}

/** Segue o sumário: se a entrada mudar de página ou de nome, o item muda junto. */
export function tocItem(entry: ScoreTocEntry): SetlistItemInput {
  return {
    ...WHOLE_SCORE,
    tocEntryId: entry.id,
    label: entry.label,
    startPage: entry.targetPageNumber,
    endPage: entry.endPageNumber,
  };
}

export function itemCountLabel(count: number): string {
  return count === 0 ? 'Vazio' : count === 1 ? '1 partitura' : `${count} partituras`;
}
