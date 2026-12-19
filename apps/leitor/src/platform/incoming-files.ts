import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

type ReceivedFile = { name: string; mimeType: string; uri: string };

type IncomingFilesPlugin = {
  /** Copia para a pasta temporária e devolve o que outros apps mandaram, uma vez só. */
  take: () => Promise<{ files: ReceivedFile[]; failed: number }>;
  /** Apaga as cópias temporárias, já lidas. */
  clear: () => Promise<void>;
  addListener: (event: 'received', listener: () => void) => Promise<PluginListenerHandle>;
};

const IncomingFiles = registerPlugin<IncomingFilesPlugin>('IncomingFiles');

export type IncomingFilesResult = { files: File[]; failed: number };

/** Arquivos vindos de "Compartilhar com" e "Abrir com". Devolve como parar de ouvir. */
export function listenForIncomingFiles(
  onFiles: (result: IncomingFilesResult) => void,
): () => void {
  if (Capacitor.getPlatform() !== 'android') {
    return () => {};
  }

  async function collect() {
    const taken = await IncomingFiles.take();
    let failed = taken.failed;
    const files: File[] = [];
    for (const item of taken.files) {
      try {
        const response = await fetch(Capacitor.convertFileSrc(item.uri));
        if (!response.ok) {
          throw new Error(`file_not_found: ${item.name}`);
        }
        files.push(new File([await response.arrayBuffer()], item.name, { type: item.mimeType }));
      } catch (error) {
        console.error('Falha ao ler um arquivo recebido', error);
        failed += 1;
      }
    }
    if (taken.files.length > 0) {
      await IncomingFiles.clear();
    }
    if (files.length > 0 || failed > 0) {
      onFiles({ files, failed });
    }
  }

  // Um de cada vez: limpar a pasta não pode apagar o que outra leitura ainda vai abrir.
  let last = Promise.resolve();
  const enqueue = () => {
    last = last.then(collect).catch((error: unknown) => {
      console.error('Falha ao receber arquivos', error);
      onFiles({ files: [], failed: 1 });
    });
  };

  const listener = IncomingFiles.addListener('received', enqueue);
  // O que abriu o app chegou antes de alguém ouvir.
  enqueue();
  return () => {
    void listener.then((handle) => handle.remove());
  };
}
