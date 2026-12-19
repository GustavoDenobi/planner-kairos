import { useState, type ReactNode } from 'react';
import { Modal } from '@kairos/ui/Modal';
import { IconPen, IconScoreSheet } from '@kairos/ui/icons';
import { isScoreFile, type PieceFile } from '../data/repertoire';
import { primaryButtonClass, secondaryButtonClass } from '../pages/form-classes';
import { deliverFile } from '../platform/file-delivery';
import { useLibrary } from './library-context';

export type ShareableFile = Pick<PieceFile, 'id' | 'title' | 'mimeType' | 'storagePath'>;

function shareName(file: ShareableFile): string {
  return `${file.title}.${file.storagePath.split('.').pop()}`;
}

/** Compartilha um arquivo; se a partitura tem anotações, pergunta se elas vão junto. */
export function useFileShare(onError: (message: string) => void): {
  share: (file: ShareableFile) => Promise<void>;
  sharing: boolean;
  shareModal: ReactNode;
} {
  const { repertoire } = useLibrary();
  const [choosing, setChoosing] = useState<ShareableFile | null>(null);
  const [sharing, setSharing] = useState(false);

  async function run(action: () => Promise<void>, failure: string) {
    setSharing(true);
    try {
      await action();
    } catch (error) {
      console.error(failure, error);
      onError(failure);
    } finally {
      setSharing(false);
    }
  }

  async function deliver(file: ShareableFile, data: BlobPart) {
    await deliverFile(new File([data], shareName(file), { type: file.mimeType }));
    setChoosing(null);
  }

  const shareOriginal = (file: ShareableFile) =>
    run(
      async () => deliver(file, await repertoire.readFile(file)),
      'Não foi possível compartilhar o arquivo.',
    );

  const shareAnnotated = (file: ShareableFile) =>
    run(async () => {
      const [pdf, annotations, { buildAnnotatedPdf }] = await Promise.all([
        repertoire.readFile(file),
        repertoire.listAnnotations(file.id),
        import('@kairos/reader/annotations'),
      ]);
      const annotated = await buildAnnotatedPdf(
        new Uint8Array(await pdf.arrayBuffer()),
        annotations,
      );
      await deliver(file, new Uint8Array(annotated));
    }, 'Não foi possível compartilhar com as anotações. Tente sem elas.');

  return {
    sharing,
    share: async (file) => {
      let annotated = false;
      if (isScoreFile(file)) {
        await run(async () => {
          annotated = (await repertoire.listAnnotations(file.id)).length > 0;
        }, 'Não foi possível compartilhar o arquivo.');
      }
      if (annotated) {
        setChoosing(file);
      } else {
        await shareOriginal(file);
      }
    },
    shareModal: choosing ? (
      <Modal
        open
        onClose={() => setChoosing(null)}
        closable={!sharing}
        title="Compartilhar partitura"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Esta partitura tem anotações. Como quer compartilhar <strong>{choosing.title}</strong>?
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void shareAnnotated(choosing)}
              disabled={sharing}
              className={primaryButtonClass}
            >
              <IconPen className="h-4 w-4" />
              Com anotações
            </button>
            <button
              type="button"
              onClick={() => void shareOriginal(choosing)}
              disabled={sharing}
              className={secondaryButtonClass}
            >
              <IconScoreSheet className="h-4 w-4" />
              Sem anotações
            </button>
          </div>
        </div>
      </Modal>
    ) : null,
  };
}
