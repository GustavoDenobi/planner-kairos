import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { IconTrash } from '@kairos/ui/icons';
import { Modal } from '@kairos/ui/Modal';
import { useLibrary } from '../app/library-context';
import type { Piece, PieceInfo } from '../data/repertoire';
import { dangerButtonClass, primaryButtonClass, secondaryButtonClass } from './form-classes';
import { PieceFields } from './PieceFields';

type PieceEditModalProps = {
  piece: Piece;
  onClose: () => void;
  onSaved: () => void;
  onRemoved: () => void;
};

export function PieceEditModal({ piece, onClose, onSaved, onRemoved }: PieceEditModalProps) {
  const { repertoire } = useLibrary();
  const [info, setInfo] = useState<PieceInfo>({
    title: piece.title,
    composer: piece.composer,
    categoryId: piece.categoryId,
  });
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>, done: () => void, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      done();
    } catch (cause) {
      console.error(failure, cause);
      setError(failure);
      setConfirming(false);
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(
      () => repertoire.updatePiece(piece.id, info),
      onSaved,
      'Não foi possível salvar a obra.',
    );
  }

  return (
    <>
      <Modal open onClose={onClose} closable={!busy} title="Editar obra">
        <form onSubmit={submit} className="space-y-4">
          <PieceFields value={info} onChange={setInfo} disabled={busy} />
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
        title="Excluir obra"
        message={
          <span>
            Excluir <strong>{piece.title}</strong>, seus arquivos e anotações? A obra também sai dos
            setlists. As gravações continuam em Ferramentas, e os arquivos originais, fora do app,
            não são apagados.
          </span>
        }
        confirmLabel="Excluir"
        isConfirming={busy}
        onConfirm={() =>
          void run(
            () => repertoire.removePiece(piece.id),
            onRemoved,
            'Não foi possível excluir a obra.',
          )
        }
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
