import { AudioPlayerModal } from '@kairos/ui/AudioPlayerModal';
import { useFileUrl } from '../app/useFileUrl';
import type { PieceFile } from '../data/repertoire';

export function AudioFilePlayer({ file, onClose }: { file: PieceFile; onClose: () => void }) {
  const { url, failed } = useFileUrl(file);
  return (
    <AudioPlayerModal
      open
      onClose={onClose}
      title={file.title}
      url={url}
      canDownload={false}
      isLoading={!url && !failed}
      error={failed ? 'Não foi possível abrir este áudio.' : null}
    />
  );
}
