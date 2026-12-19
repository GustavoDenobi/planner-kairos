import { useState, type ReactNode } from 'react';
import { AudioPickerModal } from '@kairos/ui/AudioPickerModal';
import { InlineAudioBar } from '@kairos/ui/InlineAudioBar';
import { useLibrary } from '../app/library-context';
import { useFileUrl } from '../app/useFileUrl';
import { isScoreFile, type PieceFile } from '../data/repertoire';
import { FilePickerButton } from '../pages/FilePickerButton';
import { importMessage } from '../pages/import-message';

/** Áudios da obra tocando junto com a partitura. */
export function useScoreAudio(
  pieceId: string,
  initialAudios: PieceFile[],
  onMessage: (message: string | null) => void,
): { open: () => void; active: boolean; bar: ReactNode; picker: ReactNode } {
  const { repertoire } = useLibrary();
  const [audios, setAudios] = useState(initialAudios);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [playing, setPlaying] = useState<PieceFile | null>(null);
  const { url, failed } = useFileUrl(playing);

  async function add(files: File[]) {
    setAdding(true);
    try {
      const results = [];
      for (const file of files) {
        results.push(await repertoire.importFile(file, { pieceId }));
      }
      const piece = await repertoire.getPiece(pieceId);
      setAudios(piece?.files.filter((file) => !isScoreFile(file)) ?? []);
      onMessage(importMessage(results));
    } catch (error) {
      console.error('Falha ao adicionar o áudio', error);
      onMessage('Não foi possível adicionar o áudio.');
    } finally {
      setAdding(false);
    }
  }

  return {
    active: playing !== null,
    open: () => {
      if (audios.length === 1) {
        setPlaying(audios[0]!);
      } else {
        setPicking(true);
      }
    },
    bar: failed ? (
      <p className="border-b border-border bg-surface px-4 py-2 text-sm text-red-600">
        Não foi possível abrir este áudio.
      </p>
    ) : url ? (
      <InlineAudioBar url={url} onClose={() => setPlaying(null)} />
    ) : null,
    picker: (
      <AudioPickerModal
        open={picking}
        onClose={() => setPicking(false)}
        items={audios}
        onSelect={(id) => setPlaying(audios.find((audio) => audio.id === id) ?? null)}
        footer={
          <FilePickerButton
            label="Áudio"
            accept="audio/*"
            onFiles={(files) => void add(files)}
            disabled={adding}
          />
        }
      />
    ),
  };
}
