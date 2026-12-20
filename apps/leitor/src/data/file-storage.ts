/** Arquivos do app (PDFs e áudios), por caminho relativo. */
export type FileStorage = {
  write: (path: string, data: Blob) => Promise<void>;
  /** Rejeita se o arquivo não existir. */
  read: (path: string, mimeType: string) => Promise<Blob>;
  /** Tamanho em bytes, ou nulo se o arquivo não existir. */
  size: (path: string) => Promise<number | null>;
  /** Não reclama se o arquivo já não existir. */
  remove: (path: string) => Promise<void>;
};
