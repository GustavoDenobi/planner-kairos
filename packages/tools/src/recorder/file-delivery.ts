import { createContext, useContext } from 'react';
import { downloadBlob } from '@kairos/ui/download-url';
import { getNativeFiles } from '@kairos/ui/native-files';

/** Como o app entrega um arquivo para fora (compartilhar e baixar). */
export type FileDelivery = {
  canShare: (file: File) => boolean;
  share: (file: File) => Promise<void>;
  /** Ausente onde não há "baixar" (no app nativo, compartilhar já oferece salvar). */
  download?: (file: File) => void;
};

export const webFileDelivery: FileDelivery = {
  canShare: (file) =>
    getNativeFiles() !== null ||
    (typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })),
  share: async (file) => {
    const nativeFiles = getNativeFiles();
    if (nativeFiles) {
      await nativeFiles.share(file);
      return;
    }
    if (!webFileDelivery.canShare(file)) {
      throw new Error('share_unavailable');
    }
    await navigator.share({ files: [file], title: file.name });
  },
  download: (file) => {
    void downloadBlob(file, file.name).catch((error) => console.error('download failed:', error));
  },
};

/** Sem provedor, usa as funções do navegador. */
export const FileDeliveryContext = createContext<FileDelivery>(webFileDelivery);

export function useFileDelivery(): FileDelivery {
  return useContext(FileDeliveryContext);
}
