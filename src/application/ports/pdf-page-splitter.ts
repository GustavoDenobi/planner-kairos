/** Recorta um PDF em vários arquivos, um por grupo de páginas. */
export type PdfPageSplitter = {
  /**
   * Baixa o PDF do endereço (URL assinada) e devolve um PDF por grupo de páginas,
   * na mesma ordem. Os índices das páginas começam em 0.
   */
  extractPageGroups(sourceUrl: string, pageGroups: number[][]): Promise<Blob[]>;
  /** Primeira página de um PDF local, como um PDF pequeno (para análises que só precisam dela). */
  extractFirstPage(source: Blob): Promise<Blob>;
};
