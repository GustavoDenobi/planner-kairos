import type { PieceFileWithLinks } from '@/domain/repertoire';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import { formatPartLinks } from '@/ui/features/repertoire/repertoire-labels';
import { AudioPickerModal } from '@kairos/ui/AudioPickerModal';

type PieceAudioPickerModalProps = {
  open: boolean;
  onClose: () => void;
  files: PieceFileWithLinks[];
  parts: PartWithDivisions[];
  onSelect: (file: PieceFileWithLinks) => void;
};

export function PieceAudioPickerModal({
  open,
  onClose,
  files,
  parts,
  onSelect,
}: PieceAudioPickerModalProps) {
  return (
    <AudioPickerModal
      open={open}
      onClose={onClose}
      items={files.map((file) => ({
        id: file.id,
        title: file.title,
        detail:
          file.partLinks.length > 0 ? formatPartLinks(file.partLinks, parts) : 'Áudio geral',
      }))}
      onSelect={(id) => {
        const file = files.find((item) => item.id === id);
        if (file) {
          onSelect(file);
        }
      }}
    />
  );
}
