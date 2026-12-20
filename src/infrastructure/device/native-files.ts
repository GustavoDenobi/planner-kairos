import { registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { NativeFiles } from '@kairos/ui/native-files';

/** `NativeFilesPlugin.java`. */
const NativeFilesPlugin = registerPlugin<{
  save(options: { uri: string; name: string; mimeType: string }): Promise<{ saved: boolean }>;
  print(options: { uri: string; name: string }): Promise<void>;
}>('NativeFiles');

const OUTBOX = 'saida';
/** Múltiplo de 3, para cada pedaço virar base64 sem preenchimento no meio do arquivo. */
const CHUNK_BYTES = 3 * 512 * 1024;

export function safeFilename(name: string): string {
  const cleaned = Array.from(name)
    .map((char) => (char.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(char) ? '-' : char))
    .join('')
    .replace(/^\.+/, '')
    .trim();
  return cleaned || 'arquivo';
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.readAsDataURL(blob);
  });
}

/** Grava no cache do app e devolve o endereço; limpa antes o que sobrou da entrega anterior. */
async function writeToCache(file: File): Promise<string> {
  await Filesystem.rmdir({ path: OUTBOX, directory: Directory.Cache, recursive: true }).catch(
    () => {},
  );
  const target = { path: `${OUTBOX}/${safeFilename(file.name)}`, directory: Directory.Cache };
  await Filesystem.writeFile({
    ...target,
    data: await toBase64(file.slice(0, CHUNK_BYTES)),
    recursive: true,
  });
  for (let start = CHUNK_BYTES; start < file.size; start += CHUNK_BYTES) {
    await Filesystem.appendFile({
      ...target,
      data: await toBase64(file.slice(start, start + CHUNK_BYTES)),
    });
  }
  return (await Filesystem.getUri(target)).uri;
}

export function createNativeFiles(): NativeFiles {
  return {
    async save(file) {
      const uri = await writeToCache(file);
      await NativeFilesPlugin.save({
        uri,
        name: safeFilename(file.name),
        mimeType: file.type.split(';')[0] || 'application/octet-stream',
      });
    },
    async share(file) {
      const uri = await writeToCache(file);
      try {
        await Share.share({ title: file.name, files: [uri] });
      } catch (error) {
        if (error instanceof Error && /cancel/i.test(error.message)) {
          throw new DOMException('share_cancelled', 'AbortError');
        }
        throw error;
      }
    },
    async print(file) {
      await NativeFilesPlugin.print({ uri: await writeToCache(file), name: file.name });
    },
  };
}
