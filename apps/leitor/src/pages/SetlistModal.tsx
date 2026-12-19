import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { IconTrash } from '@kairos/ui/icons';
import { Modal } from '@kairos/ui/Modal';
import { useLibrary } from '../app/library-context';
import {
  dangerButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './form-classes';

type SetlistModalProps = {
  /** Sem setlist: cria um novo. */
  setlist: { id: string; name: string } | null;
  onClose: () => void;
  onSaved: (id: string) => void;
  onRemoved?: () => void;
};

export function SetlistModal({ setlist, onClose, onSaved, onRemoved }: SetlistModalProps) {
  const { setlists } = useLibrary();
  const [name, setName] = useState(setlist?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      console.error(failure, cause);
      setError(failure);
      setConfirming(false);
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      if (setlist) {
        await setlists.rename(setlist.id, name);
        onSaved(setlist.id);
      } else {
        onSaved(await setlists.create(name));
      }
    }, 'Não foi possível salvar o setlist.');
  }

  function remove() {
    if (setlist) {
      void run(async () => {
        await setlists.remove(setlist.id);
        onRemoved?.();
      }, 'Não foi possível excluir o setlist.');
    }
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        closable={!busy}
        title={setlist ? 'Editar setlist' : 'Novo setlist'}
      >
        <form onSubmit={submit} className="space-y-4">
          <label className="block space-y-1">
            <span className={labelClass}>Nome</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              autoFocus={!setlist}
              disabled={busy}
              className={inputClass}
            />
          </label>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="flex justify-between gap-2 border-t border-border pt-4">
            {setlist ? (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                disabled={busy}
                className={dangerButtonClass}
              >
                <IconTrash className="h-4 w-4" />
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} disabled={busy} className={secondaryButtonClass}>
                Cancelar
              </button>
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? 'Salvando…' : setlist ? 'Salvar' : 'Criar'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
      <ConfirmModal
        open={confirming}
        title="Excluir setlist"
        message={
          <span>
            Excluir <strong>{setlist?.name}</strong>? As obras continuam no repertório.
          </span>
        }
        confirmLabel="Excluir"
        isConfirming={busy}
        onConfirm={remove}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
