import { createContext, useContext } from 'react';

/** Como o app entrega um arquivo para fora (compartilhar e baixar). */
export type FileDelivery = {
  canShare: (file: File) => boolean;
  share: (file: File) => Promise<void>;
  /** Ausente onde não há "baixar" (no app nativo, compartilhar já oferece salvar). */
  download?: (file: File) => void;
};

export const webFileDelivery: FileDelivery = {
  canShare: (file) =>
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] }),
  share: async (file) => {
    if (!webFileDelivery.canShare(file)) {
      throw new Error('share_unavailable');
    }
    await navigator.share({ files: [file], title: file.name });
  },
  download: (file) => {
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.name;
    anchor.click();
    URL.revokeObjectURL(url);
  },
};

/** Sem provedor, usa as funções do navegador. */
export const FileDeliveryContext = createContext<FileDelivery>(webFileDelivery);

export function useFileDelivery(): FileDelivery {
  return useContext(FileDeliveryContext);
}
