/** Arquivos do app (PDFs e áudios), por caminho relativo. */
export type FileStorage = {
  write: (path: string, data: Blob) => Promise<void>;
  /** Rejeita se o arquivo não existir. */
  read: (path: string, mimeType: string) => Promise<Blob>;
  /** Não reclama se o arquivo já não existir. */
  remove: (path: string) => Promise<void>;
};
