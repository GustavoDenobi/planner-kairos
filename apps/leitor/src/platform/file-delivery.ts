import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { webFileDelivery, type FileDelivery } from '@kairos/tools/file-delivery';
import { isShareCancellation } from '@kairos/ui/share-cancellation';
import { writeNativeFile } from './native-files';

const SHARE_FOLDER = 'compartilhar';

function safeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|%#]/g, '-').trim() || 'arquivo';
}

/** No Android e no iOS o arquivo vai para uma pasta temporária e abre a folha do sistema. */
const nativeFileDelivery: FileDelivery = {
  canShare: () => true,
  share: async (file) => {
    const directory = Directory.Cache;
    // O que foi compartilhado antes já não serve.
    await Filesystem.rmdir({ path: SHARE_FOLDER, directory, recursive: true }).catch(() => {});
    const path = `${SHARE_FOLDER}/${safeFileName(file.name)}`;
    const uri = await writeNativeFile(path, directory, file);
    try {
      await Share.share({ files: [uri], dialogTitle: 'Compartilhar' });
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) {
        throw new DOMException(error.message, 'AbortError');
      }
      throw error;
    }
  },
};

export const fileDelivery: FileDelivery = Capacitor.isNativePlatform()
  ? nativeFileDelivery
  : webFileDelivery;

/** Compartilha ou, onde não dá (navegador), baixa. Fechar a folha do sistema não é erro. */
export async function deliverFile(file: File): Promise<void> {
  try {
    if (fileDelivery.canShare(file)) {
      await fileDelivery.share(file);
      return;
    }
  } catch (error) {
    if (isShareCancellation(error)) {
      return;
    }
    if (!fileDelivery.download) {
      throw error;
    }
  }
  fileDelivery.download?.(file);
}
