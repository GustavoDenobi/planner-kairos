import type { PartWithDivisions } from '@/application/ports/part-repository';
import { playlistItemLabel, playlistItemObservation, type ReadingPlaylistItemDetail } from '@/domain/repertoire';
import { formatPartLinks } from '@/ui/features/repertoire/repertoire-labels';
import { isPlaylistItemAvailable } from '@/ui/features/repertoire/playlist-reader-item-cache';
import { SetlistItemsModal } from '@kairos/reader/setlist';

type ReadingPlaylistItemsModalProps = {
  open: boolean;
  onClose: () => void;
  playlistName: string;
  items: ReadingPlaylistItemDetail[];
  currentIndex: number;
  parts: PartWithDivisions[];
  onSelect: (index: number) => void;
};

export function ReadingPlaylistItemsModal({
  playlistName,
  items,
  parts,
  ...modal
}: ReadingPlaylistItemsModalProps) {
  return (
    <SetlistItemsModal
      {...modal}
      name={playlistName}
      items={items.map((item) => ({
        id: item.id,
        fileTitle: item.fileTitle,
        pieceTitle: item.pieceTitle,
        partLabel: parts.length > 0 ? formatPartLinks(item.partLinks, parts) : null,
        detail: [playlistItemLabel(item), playlistItemObservation(item)].filter(Boolean).join(' · '),
        unavailableReason: isPlaylistItemAvailable(item) ? null : 'Obra removida do catálogo',
        category: item.pieceCategory,
      }))}
    />
  );
}
