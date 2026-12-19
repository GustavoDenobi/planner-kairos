import { Filesystem, type Directory } from '@capacitor/filesystem';
import { base64Chunks } from './blob-base64';

/** Grava por pedaços e devolve o endereço nativo do arquivo. */
export async function writeNativeFile(
  path: string,
  directory: Directory,
  data: Blob,
): Promise<string> {
  const { uri } = await Filesystem.writeFile({ path, directory, data: '', recursive: true });
  for await (const chunk of base64Chunks(data)) {
    await Filesystem.appendFile({ path, directory, data: chunk });
  }
  return uri;
}
