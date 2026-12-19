import { useEffect, useState } from 'react';
import { AudioPlayerModal } from '@kairos/ui/AudioPlayerModal';
import { useLibrary } from '../app/library-context';
import type { PieceFile } from '../data/repertoire';

export function AudioFilePlayer({ file, onClose }: { file: PieceFile; onClose: () => void }) {
  const { repertoire } = useLibrary();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    repertoire.readFile(file).then(
      (data) => {
        if (!cancelled) {
          objectUrl = URL.createObjectURL(data);
          setUrl(objectUrl);
        }
      },
      (cause: unknown) => {
        console.error('Falha ao abrir o áudio', cause);
        if (!cancelled) {
          setError('Não foi possível abrir este áudio.');
        }
      },
    );
    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [file, repertoire]);

  return (
    <AudioPlayerModal
      open
      onClose={onClose}
      title={file.title}
      url={url}
      canDownload={false}
      isLoading={!url && !error}
      error={error}
    />
  );
}
