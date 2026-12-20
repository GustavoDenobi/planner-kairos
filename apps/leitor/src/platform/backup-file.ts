import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { base64Chunks } from './blob-base64';

type SaveFilePlugin = {
  /** Pergunta onde salvar (pastas do aparelho, Drive…) e copia o arquivo para lá. */
  save: (options: { uri: string; name: string; mimeType: string }) => Promise<{ saved: boolean }>;
};

const SaveFile = registerPlugin<SaveFilePlugin>('SaveFile');

const MIME_TYPE = 'application/zip';

/** Arquivo montado aos poucos e salvo onde o usuário escolher. */
export type BackupFile = {
  write: (chunk: Blob) => Promise<void>;
  /** Falso quando o usuário desiste de escolher o lugar. */
  save: () => Promise<boolean>;
  /** Apaga a cópia temporária. */
  discard: () => Promise<void>;
};

async function createNativeBackupFile(name: string): Promise<BackupFile> {
  const directory = Directory.Cache;
  const path = 'backup/backup.zip';
  const { uri } = await Filesystem.writeFile({ path, directory, data: '', recursive: true });
  return {
    write: async (chunk) => {
      for await (const data of base64Chunks(chunk)) {
        await Filesystem.appendFile({ path, directory, data });
      }
    },
    save: async () => (await SaveFile.save({ uri, name, mimeType: MIME_TYPE })).saved,
    discard: async () => {
      await Filesystem.deleteFile({ path, directory }).catch(() => {});
    },
  };
}

function createWebBackupFile(name: string): BackupFile {
  let chunks: Blob[] = [];
  return {
    write: async (chunk) => {
      chunks.push(chunk);
    },
    save: async () => {
      const url = URL.createObjectURL(new Blob(chunks, { type: MIME_TYPE }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      URL.revokeObjectURL(url);
      return true;
    },
    discard: async () => {
      chunks = [];
    },
  };
}

export async function createBackupFile(name: string): Promise<BackupFile> {
  return Capacitor.isNativePlatform() ? createNativeBackupFile(name) : createWebBackupFile(name);
}
