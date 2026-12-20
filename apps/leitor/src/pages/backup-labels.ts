import type { BackupErrorReason, BackupSummary } from '../data/backup';

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** "12 obras, 1 setlist e 3 gravações". */
export function describeSummary({ pieces, setlists, recordings }: BackupSummary): string {
  return `${count(pieces, 'obra', 'obras')}, ${count(setlists, 'setlist', 'setlists')} e ${count(
    recordings,
    'gravação',
    'gravações',
  )}`;
}

/** Data e hora locais, para os arquivos ficarem em ordem na pasta. */
export function backupFileName(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  const day = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-');
  return `Leitor Musical ${day} ${two(date.getHours())}h${two(date.getMinutes())}.zip`;
}

export function backupErrorMessage(reason: BackupErrorReason): string {
  switch (reason) {
    case 'invalid':
      return 'Este arquivo não é um backup do Leitor Musical ou está danificado.';
    case 'newer':
      return 'Este backup é de uma versão mais nova. Atualize o app para restaurar.';
    case 'too_large':
      return 'O acervo passa de 4 GB, o limite do backup. Exclua gravações ou áudios grandes.';
  }
}
