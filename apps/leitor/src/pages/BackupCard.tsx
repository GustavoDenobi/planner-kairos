import { useRef, useState } from 'react';
import { useStudyRecordingSession } from '@kairos/tools/recording-session-context';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { IconDownload, IconUpload } from '@kairos/ui/icons';
import { Modal } from '@kairos/ui/Modal';
import { Toast } from '@kairos/ui/Toast';
import { useScreenWakeLock } from '@kairos/ui/useScreenWakeLock';
import { useLibrary } from '../app/library-context';
import { backupPreferences } from '../app/preferences';
import { BackupError, type BackupSummary, type OpenedBackup } from '../data/backup';
import { createBackupFile } from '../platform/backup-file';
import { backupErrorMessage, backupFileName, describeSummary } from './backup-labels';
import { primaryButtonClass, secondaryButtonClass } from './form-classes';

type Work = { title: string; done: number; total: number };

const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(iso),
  );

/** Salva e restaura o acervo inteiro em um arquivo só. */
export function BackupCard() {
  const { backups } = useLibrary();
  const { isMicrophoneClaimed } = useStudyRecordingSession();
  const inputRef = useRef<HTMLInputElement>(null);
  const [lastBackupAt, setLastBackupAt] = useState(() => backupPreferences.load().lastBackupAt);
  const [work, setWork] = useState<Work | null>(null);
  const [opened, setOpened] = useState<{ backup: OpenedBackup; current: BackupSummary } | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  useScreenWakeLock(work !== null);

  /** Uma tarefa por vez, com a tela bloqueada até o fim. */
  async function run(title: string, failure: string, task: () => Promise<void>) {
    setMessage(null);
    setWork({ title, done: 0, total: 0 });
    try {
      await task();
    } catch (error) {
      console.error(failure, error);
      setMessage(error instanceof BackupError ? backupErrorMessage(error.reason) : failure);
    } finally {
      setWork(null);
    }
  }

  function whenNotRecording(action: () => void) {
    if (isMicrophoneClaimed) {
      setMessage('Termine a gravação em andamento antes.');
    } else {
      action();
    }
  }

  const create = () =>
    run(
      'Fazendo backup',
      'Não foi possível fazer o backup. Verifique se há espaço livre.',
      async () => {
        const file = await createBackupFile(backupFileName(new Date()));
        try {
          const { missingFiles } = await backups.create(file.write, (done, total) =>
            setWork({ title: 'Fazendo backup', done, total }),
          );
          if (!(await file.save())) {
            return;
          }
          const at = new Date().toISOString();
          backupPreferences.save({ lastBackupAt: at });
          setLastBackupAt(at);
          setMessage(
            missingFiles === 0
              ? 'Backup salvo.'
              : `Backup salvo, mas ${
                  missingFiles === 1
                    ? '1 arquivo não foi encontrado'
                    : `${missingFiles} arquivos não foram encontrados`
                } no aparelho.`,
          );
        } finally {
          await file.discard();
        }
      },
    );

  const open = (file: File) =>
    run('Conferindo o backup', 'Não foi possível ler este arquivo.', async () => {
      const backup = await backups.open(file);
      setOpened({ backup, current: await backups.summary() });
    });

  const restore = (backup: OpenedBackup) =>
    run(
      'Restaurando',
      'Não foi possível restaurar. Seu acervo continua como estava.',
      async () => {
        setOpened(null);
        await backups.restore(backup, (done, total) =>
          setWork({ title: 'Restaurando', done, total }),
        );
        // Recarrega tudo: nenhuma tela pode continuar com o acervo antigo.
        window.location.replace('/repertorio');
        await new Promise(() => {});
      },
    );

  return (
    <section
      aria-labelledby="backup-heading"
      className="flex flex-col rounded-xl border border-border bg-surface p-4 shadow-sm"
    >
      <h2
        id="backup-heading"
        className="flex items-center gap-2 text-base font-semibold text-text"
      >
        <IconDownload className="h-5 w-5 shrink-0" aria-hidden />
        Backup
        <FieldHelp label="Backup">
          Guarda obras, partituras, anotações, ajustes de compassos, setlists e gravações em um
          arquivo só, que você salva no Google Drive ou em uma pasta. Restaurar troca tudo o que está
          no app pelo conteúdo do arquivo. Os ajustes de tela e das ferramentas não entram.
        </FieldHelp>
      </h2>
      <p className="mt-2 text-sm text-muted">
        {lastBackupAt
          ? `Último backup: ${formatDateTime(lastBackupAt)}`
          : 'Nenhum backup feito neste aparelho ainda.'}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => whenNotRecording(() => void create())}
          className={primaryButtonClass}
        >
          <IconDownload className="h-4 w-4" />
          Fazer backup
        </button>
        <button
          type="button"
          onClick={() => whenNotRecording(() => inputRef.current?.click())}
          className={secondaryButtonClass}
        >
          <IconUpload className="h-4 w-4" />
          Restaurar
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed,application/octet-stream"
          hidden
          aria-label="Escolher arquivo de backup"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // O arquivo continua legível; limpar permite escolher o mesmo de novo.
            event.target.value = '';
            if (file) {
              void open(file);
            }
          }}
        />
      </div>

      <Modal open={work !== null} onClose={() => {}} closable={false} title={work?.title ?? ''}>
        <p role="status" className="text-sm text-muted">
          {work && work.total > 0
            ? `${work.done} de ${work.total} arquivos. Não feche o app.`
            : 'Aguarde…'}
        </p>
        <progress
          aria-label="Progresso"
          value={work && work.total > 0 ? work.done : undefined}
          max={work && work.total > 0 ? work.total : undefined}
          className="mt-3 h-2 w-full accent-primary"
        />
      </Modal>
      <ConfirmModal
        open={opened !== null}
        title="Restaurar backup"
        message={
          opened ? (
            <span>
              Backup de <strong>{formatDateTime(opened.backup.createdAt)}</strong>, com{' '}
              {describeSummary(opened.backup.summary)}. Ele substitui tudo o que está no app agora:{' '}
              {describeSummary(opened.current)}. Esta ação não pode ser desfeita.
            </span>
          ) : (
            ''
          )
        }
        confirmLabel="Restaurar"
        onConfirm={() => opened && void restore(opened.backup)}
        onClose={() => setOpened(null)}
      />
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </section>
  );
}
