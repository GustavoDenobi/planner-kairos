import type { ImportResult } from '../data/repertoire';

function names(fileNames: string[]): string {
  return fileNames.length === 1 ? `“${fileNames[0]}”` : `${fileNames.length} arquivos`;
}

/** O que dizer depois de importar; nada a dizer quando um único arquivo deu certo. */
export function importMessage(results: ImportResult[]): string | null {
  const imported = results.filter((result) => result.ok).length;
  const failed = (reason: string) =>
    results.flatMap((result) => (!result.ok && result.reason === reason ? [result.fileName] : []));
  const unsupported = failed('unsupported');
  const storage = failed('storage');

  const sentences: string[] = [];
  if (imported > 0 && results.length > 1) {
    sentences.push(imported === 1 ? '1 arquivo importado.' : `${imported} arquivos importados.`);
  }
  if (unsupported.length > 0) {
    sentences.push(`${names(unsupported)}: não é PDF nem áudio.`);
  }
  if (storage.length > 0) {
    sentences.push(`Não foi possível guardar ${names(storage)}. Verifique o espaço livre.`);
  }
  return sentences.length > 0 ? sentences.join(' ') : null;
}
