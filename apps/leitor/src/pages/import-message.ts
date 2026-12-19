import type { ImportResult } from '../data/repertoire';

function names(fileNames: string[]): string {
  return fileNames.length === 1 ? `“${fileNames[0]}”` : `${fileNames.length} arquivos`;
}

/** O que dizer depois de importar; nada a dizer quando um único arquivo deu certo. */
export function importMessage(results: ImportResult[]): string | null {
  const imported = results.filter((result) => result.ok).length;
  const failed = (reason: string) =>
    results.flatMap((result) => (!result.ok && result.reason === reason ? [result.fileName] : []));
  const notPdf = failed('not-pdf');
  const storage = failed('storage');

  const sentences: string[] = [];
  if (imported > 0 && results.length > 1) {
    sentences.push(imported === 1 ? '1 partitura importada.' : `${imported} partituras importadas.`);
  }
  if (notPdf.length > 0) {
    sentences.push(`${names(notPdf)}: não é um PDF.`);
  }
  if (storage.length > 0) {
    sentences.push(`Não foi possível guardar ${names(storage)}. Verifique o espaço livre.`);
  }
  return sentences.length > 0 ? sentences.join(' ') : null;
}
