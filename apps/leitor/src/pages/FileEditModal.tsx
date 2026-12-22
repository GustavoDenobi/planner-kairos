import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { IconTrash } from '@kairos/ui/icons';
import { Modal } from '@kairos/ui/Modal';
import { useLibrary } from '../app/library-context';
import { isScoreFile, type PieceFile } from '../data/repertoire';
import {
  dangerButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './form-classes';

type FileEditModalProps = { file: PieceFile; onClose: () => void; onChanged: () => void };

export function FileEditModal({ file, onClose, onChanged }: FileEditModalProps) {
  const { repertoire } = useLibrary();
  const [title, setTitle] = useState(file.title);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
    } catch (cause) {
      console.error(failure, cause);
      setError(failure);
      setConfirming(false);
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(() => repertoire.renameFile(file.id, title), 'Não foi possível salvar o arquivo.');
  }

  return (
    <>
      <Modal open onClose={onClose} closable={!busy} title="Editar arquivo">
        <form onSubmit={submit} className="space-y-4">
          <label className="block space-y-1">
            <span className={labelClass}>Título</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              disabled={busy}
              className={inputClass}
            />
          </label>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="flex justify-between gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={busy}
              className={dangerButtonClass}
            >
              <IconTrash className="h-4 w-4" />
              Excluir
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} disabled={busy} className={secondaryButtonClass}>
                Cancelar
              </button>
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
      <ConfirmModal
        open={confirming}
        title="Excluir arquivo"
        message={
          <span>
            Excluir <strong>{file.title}</strong>
            {isScoreFile(file)
              ? ' com suas anotações, sumário e compassos? A partitura também sai dos setlists.'
              : '?'}{' '}
            O arquivo original, fora do app, não é apagado.
          </span>
        }
        confirmLabel="Excluir"
        isConfirming={busy}
        onConfirm={() =>
          void run(() => repertoire.removeFile(file), 'Não foi possível excluir o arquivo.')
        }
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
